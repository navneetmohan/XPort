import datetime
import logging
import time
from typing import Any, Dict, List, Optional
from app.core.celery_app import celery
from app.db.session import SessionLocal
from app.repositories.recommendation_repository import RecommendationRepository
from app.services.feature_engineering_service import FeatureEngineeringService
from app.services.market_data_service import MarketDataService
try:
    from app.services.portfolio_optimizer import PortfolioOptimizer
except ImportError:
    PortfolioOptimizer = None

logger = logging.getLogger(__name__)


@celery.task(name="app.core.tasks.health_check_task")
def health_check_task() -> Dict[str, Any]:
    """
    Foundation verification task.
    Verifies communication path: FastAPI -> Celery -> Redis.
    """
    return {
        "status": "ok",
        "task": "health_check_task",
        "message": "Celery worker is operational and communicating via Redis",
    }


@celery.task(name="app.core.tasks.refresh_market_data_task", bind=True)
def refresh_market_data_task(
    self,
    symbols: Optional[List[str]] = None,
    lookback_days: Optional[int] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Coherent pipeline background task:
    Celery Beat / Manual Trigger -> refresh_market_data -> fetch -> preprocess -> features -> PostgreSQL.
    """
    logger.info(f"Executing refresh_market_data_task with symbols: {symbols}")
    db = SessionLocal()
    pipeline_start = datetime.datetime.now(datetime.timezone.utc)
    try:
        parsed_start = datetime.date.fromisoformat(start_date) if start_date else None
        parsed_end = datetime.date.fromisoformat(end_date) if end_date else None

        # 1 & 2. Fetch, preprocess, and persist raw market data
        md_service = MarketDataService(db)
        sync_result = md_service.sync_market_data(
            symbols=symbols,
            lookback_days=lookback_days,
            start_date=parsed_start,
            end_date=parsed_end,
        )

        # 3 & 4. Compute and persist engineered features
        fe_summary = {"status": "skipped", "total_upserted": 0, "symbols_processed": []}
        try:
            fe_service = FeatureEngineeringService(db)
            processed_symbols = sync_result.get("symbols_processed", [])
            target_fe_symbols = processed_symbols if processed_symbols else symbols
            fe_summary = fe_service.generate_features_for_all(symbols=target_fe_symbols)
        except Exception as fe_exc:
            logger.warning(f"Feature calculation notice during refresh pipeline: {fe_exc}")
            fe_summary = {"status": "notice", "error": str(fe_exc)}

        pipeline_duration = (datetime.datetime.now(datetime.timezone.utc) - pipeline_start).total_seconds()

        # Top-level keys include both market data sync summary and features
        sync_result["features"] = fe_summary
        sync_result["pipeline_duration_seconds"] = round(pipeline_duration, 2)
        sync_result["status"] = "success" if not sync_result.get("failures") else "completed_with_warnings"
        return sync_result
    except Exception as exc:
        logger.error(f"Fatal error executing refresh_market_data_task: {exc}", exc_info=True)
        return {
            "status": "error",
            "error": str(exc),
            "rows_fetched": 0,
            "rows_inserted_updated": 0,
            "failures": [{"symbol": "ALL", "reason": str(exc)}],
            "symbols_requested": symbols or [],
            "completed_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        }
    finally:
        try:
            db.close()
        except Exception:
            pass


# Backward-compatible Celery task alias
@celery.task(name="app.core.tasks.sync_market_data_task", bind=True)
def sync_market_data_task(
    self,
    symbols: Optional[List[str]] = None,
    lookback_days: Optional[int] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> Dict[str, Any]:
    """Alias for refresh_market_data_task for backward compatibility."""
    return refresh_market_data_task(
        symbols=symbols,
        lookback_days=lookback_days,
        start_date=start_date,
        end_date=end_date,
    )


# Function aliases for direct task dispatching
refresh_market_data = refresh_market_data_task
sync_market_data = sync_market_data_task


@celery.task(name="app.core.tasks.calculate_features_task")
def calculate_features_task(symbols: Optional[List[str]] = None) -> Dict[str, Any]:
    """
    Celery task to compute technical indicators and feature engineering records.
    """
    logger.info(f"Executing calculate_features_task with symbols: {symbols}")
    db = SessionLocal()
    try:
        service = FeatureEngineeringService(db)
        return service.generate_features_for_all(symbols=symbols)
    except Exception as exc:
        logger.error(f"Error executing calculate_features_task: {exc}", exc_info=True)
        return {"status": "error", "error": str(exc)}
    finally:
        db.close()


@celery.task(name="app.core.tasks.run_portfolio_optimization_task", bind=True)
def run_portfolio_optimization_task(
    self,
    symbols: Optional[List[str]] = None,
    pop_size: int = 50,
    generations: int = 50,
    recommendation_id: Optional[str] = None,
    risk_tolerance: str = "Moderate",
    investment_horizon: int = 5,
    investment_amount: float = 100000.0,
    liquidity_preference: str = "Medium",
    min_weight: float = 0.0,
    max_weight: Optional[float] = None,
    max_volatility: Optional[float] = None,
    inflation_rate: float = 0.06,
    risk_free_rate: float = 0.05,
    seed: int = 42,
) -> Dict[str, Any]:
    """
    Celery background task for NSGA-II Multi-Objective Portfolio Optimization.
    Executes optimization and persists Pareto portfolio results in PostgreSQL.
    """
    task_id = self.request.id if hasattr(self, "request") and self.request else None
    start_time = time.perf_counter()
    logger.info(
        f"Starting run_portfolio_optimization_task: recommendation_id={recommendation_id}, "
        f"task_id={task_id}, symbols={symbols}, pop_size={pop_size}, generations={generations}"
    )
    db = SessionLocal()
    rec_repo = RecommendationRepository(db)

    opt_params = {
        "pop_size": pop_size,
        "generations": generations,
        "risk_tolerance": risk_tolerance,
        "investment_horizon": investment_horizon,
        "investment_amount": investment_amount,
        "liquidity_preference": liquidity_preference,
        "min_weight": min_weight,
        "max_weight": max_weight,
        "max_volatility": max_volatility,
        "inflation_rate": inflation_rate,
        "risk_free_rate": risk_free_rate,
        "seed": seed,
    }

    try:
        # Retrieve existing recommendation created by FastAPI (or create safely if invoked directly)
        if recommendation_id:
            existing = rec_repo.get_by_id_or_task_id(recommendation_id)
            if existing is not None:
                if existing.status == "COMPLETED" and existing.result_data:
                    logger.info(
                        f"Duplicate delivery skipped for completed recommendation_id={recommendation_id}, task_id={task_id}"
                    )
                    return existing.result_data
                rec_repo.update_recommendation(
                    recommendation_id, status="RUNNING", task_id=task_id
                )
            else:
                rec = rec_repo.get_or_create_recommendation(
                    symbols={"symbols": symbols or []},
                    task_id=task_id,
                    recommendation_id=recommendation_id,
                    parameters=opt_params,
                )
                if rec.status == "COMPLETED" and rec.result_data:
                    logger.info(
                        f"Duplicate delivery skipped for completed recommendation_id={recommendation_id}, task_id={task_id}"
                    )
                    return rec.result_data
                rec_repo.update_recommendation(
                    recommendation_id, status="RUNNING", task_id=task_id
                )

        # First ensure features are generated for symbols if needed
        fe_service = FeatureEngineeringService(db)
        fe_service.generate_features_for_all(symbols=symbols)

        # Run NSGA-II Optimization
        global PortfolioOptimizer
        if PortfolioOptimizer is None:
            from app.services.portfolio_optimizer import PortfolioOptimizer
        optimizer = PortfolioOptimizer(db)
        result = optimizer.optimize(
            symbols=symbols or ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "INFY.NS", "ICICIBANK.NS"],
            pop_size=pop_size,
            generations=generations,
            risk_free_rate=risk_free_rate,
            risk_tolerance=risk_tolerance,
            investment_horizon=investment_horizon,
            investment_amount=investment_amount,
            liquidity_preference=liquidity_preference,
            min_weight=min_weight,
            max_weight=max_weight,
            max_volatility=max_volatility,
            inflation_rate=inflation_rate,
            seed=seed,
        )

        duration_s = round(time.perf_counter() - start_time, 3)
        result["task_id"] = task_id
        result["recommendation_id"] = recommendation_id
        result["duration_seconds"] = duration_s

        logger.info(
            f"NSGA-II optimization completed: recommendation_id={recommendation_id}, "
            f"task_id={task_id}, assets={len(result.get('symbols', []))}, "
            f"pareto_solutions={result.get('num_solutions', 0)}, duration={duration_s}s"
        )

        if recommendation_id:
            rec_repo.update_recommendation(recommendation_id, status="COMPLETED", result_data=result)
            logger.info(
                f"Persisted COMPLETED recommendation_id={recommendation_id} to database."
            )
            try:
                from app.services.explainability_service import ExplainabilityService
                exp_service = ExplainabilityService(db)
                exp_service.get_or_generate_explanation(recommendation_id=recommendation_id)
            except Exception as exp_exc:
                logger.warning(
                    f"Non-fatal notice pre-computing SHAP explanation for {recommendation_id}: {exp_exc}"
                )

        return result
    except Exception as exc:
        duration_s = round(time.perf_counter() - start_time, 3)
        logger.error(
            f"Error executing run_portfolio_optimization_task "
            f"(recommendation_id={recommendation_id}, task_id={task_id}, duration={duration_s}s): {exc}",
            exc_info=True,
        )
        try:
            db.rollback()
        except Exception:
            pass
        err_res = {
            "status": "FAILED",
            "error": str(exc),
            "task_id": task_id,
            "recommendation_id": recommendation_id,
            "duration_seconds": duration_s,
        }
        if recommendation_id:
            try:
                rec_repo.update_recommendation(recommendation_id, status="FAILED", result_data=err_res)
                logger.info(f"Persisted FAILED status for recommendation_id={recommendation_id}.")
            except Exception as persist_exc:
                logger.error(
                    f"Failed to persist FAILED status for recommendation_id={recommendation_id}: {persist_exc}"
                )
        return err_res
    finally:
        db.close()


@celery.task(name="app.core.tasks.generate_portfolio_explanation_task", bind=True)
def generate_portfolio_explanation_task(
    self,
    recommendation_id: str,
    portfolio_id: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Celery background task for generating and persisting SHAP & rule-based
    explanations for a completed portfolio recommendation.
    """
    logger.info(
        f"Executing generate_portfolio_explanation_task: recommendation_id={recommendation_id}, portfolio_id={portfolio_id}"
    )
    db = SessionLocal()
    try:
        from app.services.explainability_service import ExplainabilityService
        exp_service = ExplainabilityService(db)
        return exp_service.get_or_generate_explanation(
            recommendation_id=recommendation_id,
            portfolio_id=portfolio_id,
        )
    except Exception as exc:
        logger.error(f"Error executing generate_portfolio_explanation_task: {exc}", exc_info=True)
        return {"status": "FAILED", "error": str(exc), "recommendation_id": recommendation_id}
    finally:
        db.close()


@celery.task(name="app.core.tasks.run_backtest_task", bind=True)
def run_backtest_task(self, backtest_id: str) -> Dict[str, Any]:
    """
    Celery background task for executing a persisted historical portfolio backtest.
    """
    logger.info(f"Executing run_backtest_task: backtest_id={backtest_id}")
    db = SessionLocal()
    try:
        from app.services.backtesting_service import BacktestingService
        service = BacktestingService(db)
        bt = service.execute_backtest(backtest_id)
        return {
            "backtest_id": bt.id,
            "recommendation_id": bt.recommendation_id,
            "status": bt.status,
            "total_return": bt.total_return,
            "cagr": bt.cagr,
        }
    except Exception as exc:
        logger.error(f"Error executing run_backtest_task {backtest_id}: {exc}", exc_info=True)
        return {"backtest_id": backtest_id, "status": "FAILED", "error": str(exc)}
    finally:
        db.close()


@celery.task(name="app.core.tasks.run_whatif_scenario_task", bind=True)
def run_whatif_scenario_task(self, scenario_id: str) -> Dict[str, Any]:
    """
    Celery background task for executing an isolated What-If NSGA-II scenario.
    """
    logger.info(f"Executing run_whatif_scenario_task: scenario_id={scenario_id}")
    db = SessionLocal()
    try:
        from app.services.whatif_service import WhatIfService
        service = WhatIfService(db)
        scen = service.execute_scenario(scenario_id)
        return {
            "scenario_id": scen.id,
            "parent_recommendation_id": scen.parent_recommendation_id,
            "status": scen.status,
            "selected_portfolio_id": scen.selected_portfolio_id,
        }
    except Exception as exc:
        logger.error(f"Error executing run_whatif_scenario_task {scenario_id}: {exc}", exc_info=True)
        return {"scenario_id": scenario_id, "status": "FAILED", "error": str(exc)}
    finally:
        db.close()
