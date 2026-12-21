import datetime
import logging
from typing import Any, Dict, List, Optional, Tuple
import numpy as np
import pandas as pd
from sqlalchemy.orm import Session

from app.models.backtest_result import BacktestResult
from app.models.portfolio_recommendation import PortfolioRecommendation
from app.repositories.backtest_repository import BacktestRepository
from app.repositories.market_data_repository import MarketDataRepository
from app.repositories.recommendation_repository import RecommendationRepository

logger = logging.getLogger(__name__)

MIN_BACKTEST_RETURN_DAYS = 5
SUPPORTED_REBALANCE_FREQS = {"none", "monthly", "quarterly"}


class BacktestError(Exception):
    """Base exception for historical backtesting errors."""


class BacktestNotFoundError(BacktestError):
    """Raised when recommendation, portfolio candidate, or backtest record is not found."""


class BacktestConflictError(BacktestError):
    """Raised when recommendation is not completed."""


class InsufficientBacktestDataError(BacktestError):
    """Raised when historical market data is missing or insufficient for the requested window."""


class BacktestValidationError(BacktestError):
    """Raised when backtesting configuration parameters are invalid."""


class BacktestingService:
    """
    Historical Portfolio Backtesting Engine.

    Evaluates a selected Pareto-optimal portfolio allocation over a configured
    historical window using persisted MarketData prices, accounting for
    configurable transaction costs, periodic rebalancing turnover, and
    optional benchmark comparison.
    """

    def __init__(self, db: Session):
        self.db = db
        self.rec_repo = RecommendationRepository(db)
        self.md_repo = MarketDataRepository(db)
        self.bt_repo = BacktestRepository(db)

    @staticmethod
    def resolve_portfolio_candidate(
        rec: PortfolioRecommendation,
        portfolio_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        result_data = rec.result_data or {}
        candidates: List[Dict[str, Any]] = result_data.get("pareto_portfolios") or []
        if not candidates:
            raise BacktestNotFoundError(
                f"Recommendation '{rec.id}' does not contain any Pareto portfolio candidates."
            )

        target_id = portfolio_id
        if target_id is None:
            target_id = result_data.get("recommended_portfolio_id")
        if target_id is None:
            target_id = candidates[0].get("portfolio_id")

        for cand in candidates:
            if str(cand.get("portfolio_id")) == str(target_id):
                return cand

        raise BacktestNotFoundError(
            f"Portfolio candidate '{target_id}' not found in recommendation '{rec.id}'."
        )

    @staticmethod
    def _compute_metrics(
        values: np.ndarray,
        returns: np.ndarray,
        dates: List[datetime.date],
        initial_investment: float,
        risk_free_rate: float,
    ) -> Dict[str, Any]:
        final_value = float(values[-1])
        total_return = (final_value / initial_investment) - 1.0

        days_span = max((dates[-1] - dates[0]).days, 1)
        years = max(days_span / 365.25, 1.0 / 252.0)
        if final_value > 0:
            cagr = (final_value / initial_investment) ** (1.0 / years) - 1.0
        else:
            cagr = -1.0

        ann_vol = float(np.std(returns, ddof=1) * np.sqrt(252.0)) if len(returns) > 1 else 0.0
        mean_ann_ret = float(np.mean(returns) * 252.0) if len(returns) > 0 else 0.0

        sharpe = (
            float((mean_ann_ret - risk_free_rate) / ann_vol)
            if ann_vol > 1e-9
            else None
        )

        rf_daily = risk_free_rate / 252.0
        downside_diffs = np.minimum(returns - rf_daily, 0.0)
        downside_dev = (
            float(np.sqrt(np.mean(downside_diffs ** 2)) * np.sqrt(252.0))
            if len(returns) > 0
            else 0.0
        )
        sortino = (
            float((mean_ann_ret - risk_free_rate) / downside_dev)
            if downside_dev > 1e-9
            else None
        )

        running_max = np.maximum.accumulate(values)
        drawdowns = (values - running_max) / np.where(running_max > 0, running_max, 1.0)
        max_drawdown = float(np.min(drawdowns))

        return {
            "final_value": round(final_value, 2),
            "total_return": round(total_return, 6),
            "cagr": round(float(cagr), 6),
            "annualized_volatility": round(ann_vol, 6),
            "sharpe_ratio": round(sharpe, 4) if sharpe is not None else None,
            "sortino_ratio": round(sortino, 4) if sortino is not None else None,
            "downside_deviation": round(downside_dev, 6),
            "max_drawdown": round(max_drawdown, 6),
            "drawdowns": drawdowns,
        }

    def _load_price_frame(
        self,
        symbols: List[str],
        start_date: datetime.date,
        end_date: datetime.date,
    ) -> pd.DataFrame:
        series_map: Dict[str, pd.Series] = {}
        for sym in symbols:
            recs, _ = self.md_repo.get_market_data(
                symbol=sym,
                start_date=start_date,
                end_date=end_date,
                limit=5000,
            )
            if not recs:
                raise InsufficientBacktestDataError(
                    f"No historical market data found for '{sym}' between {start_date} and {end_date}."
                )
            dates_list: List[datetime.date] = []
            prices_list: List[float] = []
            for r in recs:
                px = r.adj_close if r.adj_close is not None else r.close
                if px is not None and float(px) > 0:
                    dates_list.append(r.date)
                    prices_list.append(float(px))
            if not dates_list:
                raise InsufficientBacktestDataError(
                    f"No valid closing prices found for '{sym}' between {start_date} and {end_date}."
                )
            series_map[sym] = pd.Series(prices_list, index=dates_list, dtype=float)

        price_df = pd.DataFrame(series_map).sort_index().dropna()
        if len(price_df) < MIN_BACKTEST_RETURN_DAYS + 1:
            raise InsufficientBacktestDataError(
                f"Insufficient overlapping historical trading days ({len(price_df)}) for {symbols} "
                f"between {start_date} and {end_date}. At least {MIN_BACKTEST_RETURN_DAYS + 1} aligned "
                "trading days are required."
            )
        return price_df

    @staticmethod
    def _simulate_portfolio(
        returns_df: pd.DataFrame,
        weights: Dict[str, float],
        initial_investment: float,
        transaction_cost: float,
        rebalancing_frequency: str,
    ) -> Tuple[np.ndarray, np.ndarray, float, int]:
        symbols = list(returns_df.columns)
        target_w = np.array([weights[s] for s in symbols], dtype=float)
        target_w = target_w / np.sum(target_w)

        dates = list(returns_df.index)
        n_days = len(dates)
        values = np.zeros(n_days, dtype=float)
        port_returns = np.zeros(n_days, dtype=float)

        # Initial allocation incurs entry transaction cost
        total_costs = initial_investment * transaction_cost
        current_val = initial_investment - total_costs
        holdings = current_val * target_w
        rebalance_count = 0

        for idx in range(n_days):
            dt = dates[idx]
            day_ret_vec = returns_df.iloc[idx].values.astype(float)
            prev_val = current_val if idx > 0 else initial_investment

            # Check periodic rebalancing on first trading day of new month/quarter (after day 0)
            if idx > 0 and rebalancing_frequency in ("monthly", "quarterly"):
                prev_dt = dates[idx - 1]
                should_rebalance = False
                if rebalancing_frequency == "monthly":
                    should_rebalance = (dt.year, dt.month) != (prev_dt.year, prev_dt.month)
                elif rebalancing_frequency == "quarterly":
                    prev_q = (prev_dt.month - 1) // 3
                    curr_q = (dt.month - 1) // 3
                    should_rebalance = (dt.year, curr_q) != (prev_dt.year, prev_q)

                if should_rebalance and current_val > 0:
                    curr_w = holdings / current_val
                    turnover = float(np.sum(np.abs(target_w - curr_w)))
                    rebal_cost = current_val * turnover * transaction_cost
                    total_costs += rebal_cost
                    current_val = max(0.0, current_val - rebal_cost)
                    holdings = current_val * target_w
                    rebalance_count += 1

            holdings = holdings * (1.0 + day_ret_vec)
            current_val = float(np.sum(holdings))
            values[idx] = current_val
            port_returns[idx] = (current_val / prev_val) - 1.0 if prev_val > 0 else 0.0

        return values, port_returns, total_costs, rebalance_count

    def _compute_benchmark(
        self,
        benchmark_symbol: str,
        eval_dates: List[datetime.date],
        start_date: datetime.date,
        end_date: datetime.date,
        initial_investment: float,
        risk_free_rate: float,
        portfolio_total_return: float,
    ) -> Tuple[Dict[str, Any], Optional[np.ndarray], Optional[np.ndarray]]:
        clean_sym = benchmark_symbol.strip().upper()
        recs, _ = self.md_repo.get_market_data(
            symbol=clean_sym,
            start_date=start_date,
            end_date=end_date,
            limit=5000,
        )
        if not recs:
            return (
                {
                    "available": False,
                    "symbol": clean_sym,
                    "reason": f"No historical market data found for benchmark '{clean_sym}'.",
                },
                None,
                None,
            )

        px_map = {}
        for r in recs:
            px = r.adj_close if r.adj_close is not None else r.close
            if px is not None and float(px) > 0:
                px_map[r.date] = float(px)

        aligned_dates = [d for d in eval_dates if d in px_map]
        if len(aligned_dates) < len(eval_dates) or len(aligned_dates) < MIN_BACKTEST_RETURN_DAYS:
            return (
                {
                    "available": False,
                    "symbol": clean_sym,
                    "reason": (
                        f"Benchmark '{clean_sym}' lacks complete price coverage across the "
                        f"{len(eval_dates)} portfolio evaluation dates."
                    ),
                },
                None,
                None,
            )

        # Compute benchmark returns aligned to eval_dates (starting from price before first return if available, else first eval date)
        # eval_dates correspond to returns_df.index; find prior price if available in px_map
        sorted_all_dates = sorted(px_map.keys())
        first_eval_idx = sorted_all_dates.index(eval_dates[0])
        if first_eval_idx > 0:
            prev_px = px_map[sorted_all_dates[first_eval_idx - 1]]
            bench_prices = np.array([prev_px] + [px_map[d] for d in eval_dates], dtype=float)
            bench_rets = (bench_prices[1:] / bench_prices[:-1]) - 1.0
        else:
            bench_prices = np.array([px_map[d] for d in eval_dates], dtype=float)
            bench_rets = np.concatenate([[0.0], (bench_prices[1:] / bench_prices[:-1]) - 1.0])

        bench_values = initial_investment * np.cumprod(1.0 + bench_rets)
        metrics = self._compute_metrics(
            values=bench_values,
            returns=bench_rets,
            dates=eval_dates,
            initial_investment=initial_investment,
            risk_free_rate=risk_free_rate,
        )

        return (
            {
                "available": True,
                "symbol": clean_sym,
                "final_value": metrics["final_value"],
                "total_return": metrics["total_return"],
                "cagr": metrics["cagr"],
                "annualized_volatility": metrics["annualized_volatility"],
                "sharpe_ratio": metrics["sharpe_ratio"],
                "max_drawdown": metrics["max_drawdown"],
                "excess_return": round(portfolio_total_return - metrics["total_return"], 6),
            },
            bench_values,
            bench_rets,
        )

    def validate_and_create_backtest(
        self,
        recommendation_id: str,
        start_date: datetime.date,
        end_date: datetime.date,
        initial_investment: float = 100000.0,
        portfolio_id: Optional[int] = None,
        benchmark_symbol: Optional[str] = "NIFTYBEES.NS",
        transaction_cost: float = 0.001,
        rebalancing_frequency: str = "none",
        task_id: Optional[str] = None,
    ) -> Tuple[BacktestResult, PortfolioRecommendation, Dict[str, Any]]:
        if start_date >= end_date:
            raise BacktestValidationError("start_date must be strictly before end_date.")
        if initial_investment <= 0:
            raise BacktestValidationError("initial_investment must be greater than 0.")
        if transaction_cost < 0 or transaction_cost >= 0.5:
            raise BacktestValidationError("transaction_cost must be between 0.0 and 0.5.")
        if rebalancing_frequency not in SUPPORTED_REBALANCE_FREQS:
            raise BacktestValidationError(
                f"Unsupported rebalancing_frequency '{rebalancing_frequency}'. "
                f"Supported: {sorted(SUPPORTED_REBALANCE_FREQS)}."
            )

        rec = self.rec_repo.get_by_id_or_task_id(recommendation_id)
        if not rec:
            raise BacktestNotFoundError(f"Recommendation '{recommendation_id}' not found.")
        if rec.status != "COMPLETED" or not rec.result_data:
            raise BacktestConflictError(
                f"Recommendation '{rec.id}' is currently '{rec.status}' and cannot be backtested yet."
            )

        candidate = self.resolve_portfolio_candidate(rec, portfolio_id=portfolio_id)
        clean_bench = benchmark_symbol.strip().upper() if benchmark_symbol and benchmark_symbol.strip() else None

        bt_record = self.bt_repo.create_backtest(
            recommendation_id=rec.id,
            selected_portfolio_id=str(candidate["portfolio_id"]),
            start_date=start_date,
            end_date=end_date,
            initial_investment=float(initial_investment),
            transaction_cost=float(transaction_cost),
            rebalancing_frequency=rebalancing_frequency,
            benchmark_symbol=clean_bench,
            task_id=task_id,
        )
        return bt_record, rec, candidate

    def execute_backtest(self, backtest_id: str) -> BacktestResult:
        bt = self.bt_repo.get_by_id(backtest_id)
        if not bt:
            raise BacktestNotFoundError(f"Backtest '{backtest_id}' not found.")

        self.bt_repo.update_backtest(bt.id, status="RUNNING")

        try:
            rec = self.rec_repo.get_by_id_or_task_id(bt.recommendation_id)
            if not rec or rec.status != "COMPLETED" or not rec.result_data:
                raise BacktestConflictError(
                    f"Parent recommendation '{bt.recommendation_id}' is not completed."
                )

            candidate = self.resolve_portfolio_candidate(
                rec, portfolio_id=int(bt.selected_portfolio_id)
            )
            raw_weights: Dict[str, float] = candidate.get("weights") or {}
            active_weights = {
                sym.strip().upper(): float(w)
                for sym, w in raw_weights.items()
                if float(w) > 1e-6
            }
            if not active_weights:
                raise InsufficientBacktestDataError("Selected portfolio has no positive asset weights.")

            price_df = self._load_price_frame(
                symbols=list(active_weights.keys()),
                start_date=bt.start_date,
                end_date=bt.end_date,
            )
            returns_df = price_df.pct_change().dropna()
            if len(returns_df) < MIN_BACKTEST_RETURN_DAYS:
                raise InsufficientBacktestDataError(
                    f"Insufficient return observations ({len(returns_df)}) after differencing."
                )

            values, port_returns, total_costs, rebalance_count = self._simulate_portfolio(
                returns_df=returns_df,
                weights=active_weights,
                initial_investment=bt.initial_investment,
                transaction_cost=bt.transaction_cost,
                rebalancing_frequency=bt.rebalancing_frequency,
            )

            params = rec.parameters or (rec.result_data or {}).get("parameters") or {}
            risk_free_rate = float(params.get("risk_free_rate", 0.05))
            eval_dates = list(returns_df.index)

            metrics = self._compute_metrics(
                values=values,
                returns=port_returns,
                dates=eval_dates,
                initial_investment=bt.initial_investment,
                risk_free_rate=risk_free_rate,
            )

            bench_metrics: Optional[Dict[str, Any]] = None
            bench_values: Optional[np.ndarray] = None
            bench_rets: Optional[np.ndarray] = None
            if bt.benchmark_symbol:
                bench_metrics, bench_values, bench_rets = self._compute_benchmark(
                    benchmark_symbol=bt.benchmark_symbol,
                    eval_dates=eval_dates,
                    start_date=bt.start_date,
                    end_date=bt.end_date,
                    initial_investment=bt.initial_investment,
                    risk_free_rate=risk_free_rate,
                    portfolio_total_return=metrics["total_return"],
                )

            drawdowns = metrics["drawdowns"]
            value_history: List[Dict[str, Any]] = []
            daily_ret_series: List[Dict[str, Any]] = []

            for idx, dt in enumerate(eval_dates):
                val_entry: Dict[str, Any] = {
                    "date": dt.isoformat(),
                    "value": round(float(values[idx]), 2),
                    "drawdown": round(float(drawdowns[idx]), 6),
                }
                ret_entry: Dict[str, Any] = {
                    "date": dt.isoformat(),
                    "return": round(float(port_returns[idx]), 6),
                }
                if bench_values is not None and bench_rets is not None:
                    val_entry["benchmark_value"] = round(float(bench_values[idx]), 2)
                    ret_entry["benchmark_return"] = round(float(bench_rets[idx]), 6)
                value_history.append(val_entry)
                daily_ret_series.append(ret_entry)

            additional_metrics = {
                "best_day_return": round(float(np.max(port_returns)), 6),
                "worst_day_return": round(float(np.min(port_returns)), 6),
                "average_daily_return": round(float(np.mean(port_returns)), 6),
                "downside_deviation": metrics["downside_deviation"],
                "total_transaction_costs": round(float(total_costs), 2),
                "rebalance_count": rebalance_count,
                "trading_days": len(eval_dates),
                "evaluation_start_date": eval_dates[0].isoformat(),
                "evaluation_end_date": eval_dates[-1].isoformat(),
                "risk_free_rate_used": risk_free_rate,
                "methodology_note": (
                    "Historical in-sample simulation evaluating fixed Pareto-optimal portfolio weights "
                    f"(rebalancing='{bt.rebalancing_frequency}', transaction_cost={bt.transaction_cost:.4f}). "
                    "Results reflect historical portfolio behavior over the selected window and do not "
                    "constitute out-of-sample predictive validation or complete Indian brokerage/tax modeling."
                ),
            }

            updated = self.bt_repo.update_backtest(
                bt.id,
                status="COMPLETED",
                fields={
                    "final_portfolio_value": metrics["final_value"],
                    "total_return": metrics["total_return"],
                    "cagr": metrics["cagr"],
                    "annualized_volatility": metrics["annualized_volatility"],
                    "sharpe_ratio": metrics["sharpe_ratio"],
                    "sortino_ratio": metrics["sortino_ratio"],
                    "max_drawdown": metrics["max_drawdown"],
                    "benchmark_metrics": bench_metrics,
                    "evaluation_mode": "historical_in_sample",
                    "additional_metrics": additional_metrics,
                    "portfolio_value_history": value_history,
                    "daily_returns": daily_ret_series,
                },
            )
            return updated  # type: ignore[return-value]

        except Exception as exc:
            logger.error(f"Backtest execution failed for {bt.id}: {exc}", exc_info=True)
            self.bt_repo.update_backtest(
                bt.id,
                status="FAILED",
                error_message=str(exc),
            )
            raise
