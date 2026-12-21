import datetime
import logging
from typing import Any, Dict, List, Optional, Tuple
import numpy as np
import shap
from app.models.engineered_features import EngineeredFeatures

logger = logging.getLogger(__name__)

EXPLAINER_VERSION = "shap-kernel-v1.0"
MIN_BACKGROUND_SAMPLES = 10
MAX_BACKGROUND_SAMPLES = 50
NEUTRAL_THRESHOLD = 0.005

FEATURE_ORDER: List[str] = [
    "sma_ratio",
    "ema_ratio",
    "rsi_14",
    "macd_histogram",
    "daily_return",
    "rolling_volatility",
]

FEATURE_DISPLAY_NAMES: Dict[str, str] = {
    "sma_ratio": "SMA Trend Spread (20/50)",
    "ema_ratio": "EMA Trend Spread (20/50)",
    "rsi_14": "Momentum (RSI-14)",
    "macd_histogram": "MACD Histogram",
    "daily_return": "Daily Return",
    "rolling_volatility": "Rolling Volatility (20d)",
}


class ExplainabilityError(Exception):
    """Base exception for SHAP explainability errors."""


class InsufficientExplainabilityDataError(ExplainabilityError):
    """Raised when historical engineered features are insufficient for SHAP background sampling."""


class PortfolioEvaluationModel:
    """
    Deterministic, model-agnostic portfolio evaluation scoring function.

    Receives portfolio-weighted engineered market features in FEATURE_ORDER and
    produces a scalar evaluation score aligned with XPort's multi-objective
    risk-adjusted return, trend/momentum, and volatility trade-off.

    Note: The output measures the portfolio's technical evaluation score at the
    observed market state, NOT a prediction of future investment returns.
    """

    RISK_AVERSION_MAP: Dict[str, float] = {
        "Conservative": 1.5,
        "Moderate": 1.0,
        "Aggressive": 0.6,
    }

    def __init__(
        self,
        risk_tolerance: str = "Moderate",
        liquidity_score: float = 0.5,
        risk_free_rate: float = 0.05,
    ):
        self.risk_tolerance = risk_tolerance
        self.risk_aversion = self.RISK_AVERSION_MAP.get(risk_tolerance, 1.0)
        self.liquidity_score = float(np.clip(liquidity_score, 0.0, 1.0))
        self.risk_free_rate = float(risk_free_rate)

    def evaluate(self, X: np.ndarray) -> np.ndarray:
        """
        Evaluate a 2D feature matrix of shape (n_samples, 6) in FEATURE_ORDER.
        Returns a 1D array of scalar evaluation scores.
        """
        arr = np.atleast_2d(np.asarray(X, dtype=float))
        if arr.shape[1] != len(FEATURE_ORDER):
            raise ValueError(
                f"Expected {len(FEATURE_ORDER)} features in order {FEATURE_ORDER}, got {arr.shape[1]}."
            )

        sma_ratio = arr[:, 0]
        ema_ratio = arr[:, 1]
        rsi_14 = arr[:, 2]
        macd_hist = arr[:, 3]
        daily_ret = arr[:, 4]
        rolling_vol = arr[:, 5]

        trend_sma = np.tanh(sma_ratio * 10.0) * 0.15
        trend_ema = np.tanh(ema_ratio * 10.0) * 0.15

        rsi_centered = (rsi_14 - 50.0) / 50.0
        overbought_penalty = np.maximum(0.0, (rsi_14 - 75.0) / 25.0) * 0.20
        momentum_rsi = np.tanh(rsi_centered * 1.5) * 0.12 - overbought_penalty

        macd_term = np.tanh(macd_hist * 0.25) * 0.10
        annualized_excess_ret = (daily_ret * 252.0) - self.risk_free_rate
        return_term = np.tanh(annualized_excess_ret * 1.5) * 0.28
        vol_penalty = -self.risk_aversion * np.clip(rolling_vol, 0.0, 2.0) * 0.35
        liquidity_bonus = 0.10 * self.liquidity_score

        scores = (
            trend_sma
            + trend_ema
            + momentum_rsi
            + macd_term
            + return_term
            + vol_penalty
            + liquidity_bonus
        )
        return np.asarray(scores, dtype=float)


class BackgroundDatasetBuilder:
    """
    Builds a reproducible, leakage-free background dataset from historical
    EngineeredFeatures records weighted by the selected portfolio's allocation.
    """

    @staticmethod
    def _extract_row_features(rec: EngineeredFeatures) -> Optional[np.ndarray]:
        if (
            rec.sma_20 is None
            or rec.sma_50 is None
            or rec.ema_20 is None
            or rec.ema_50 is None
            or rec.rsi_14 is None
            or rec.macd_histogram is None
            or rec.daily_return is None
            or rec.rolling_volatility is None
        ):
            return None

        sma_50 = float(rec.sma_50)
        ema_50 = float(rec.ema_50)
        if abs(sma_50) <= 1e-9 or abs(ema_50) <= 1e-9:
            return None

        sma_ratio = (float(rec.sma_20) - sma_50) / sma_50
        ema_ratio = (float(rec.ema_20) - ema_50) / ema_50
        return np.array(
            [
                sma_ratio,
                ema_ratio,
                float(rec.rsi_14),
                float(rec.macd_histogram),
                float(rec.daily_return),
                float(rec.rolling_volatility),
            ],
            dtype=float,
        )

    @classmethod
    def build(
        cls,
        features_by_symbol: Dict[str, List[EngineeredFeatures]],
        weights: Dict[str, float],
        min_samples: int = MIN_BACKGROUND_SAMPLES,
        max_samples: int = MAX_BACKGROUND_SAMPLES,
        seed: int = 42,
    ) -> Tuple[np.ndarray, datetime.date, np.ndarray, Dict[str, Any]]:
        """
        Align historical engineered features across active portfolio symbols,
        compute portfolio-weighted feature vectors per date, separate the latest
        observation (to explain) from strictly prior observations (background),
        and deterministically sample background observations.
        """
        active_weights = {
            sym.strip().upper(): float(w)
            for sym, w in weights.items()
            if float(w) > 1e-6
        }
        if not active_weights:
            raise InsufficientExplainabilityDataError(
                "Selected portfolio has no positive asset weights to explain."
            )

        weight_sum = sum(active_weights.values())
        norm_weights = {sym: w / weight_sum for sym, w in active_weights.items()}

        per_symbol_by_date: Dict[str, Dict[datetime.date, np.ndarray]] = {}
        for sym in norm_weights:
            recs = features_by_symbol.get(sym, [])
            date_map: Dict[datetime.date, np.ndarray] = {}
            for rec in recs:
                vec = cls._extract_row_features(rec)
                if vec is not None and not np.any(np.isnan(vec)):
                    date_map[rec.date] = vec
            if not date_map:
                raise InsufficientExplainabilityDataError(
                    f"No complete engineered feature records found for weighted asset '{sym}'."
                )
            per_symbol_by_date[sym] = date_map

        common_dates = sorted(
            set.intersection(*(set(dmap.keys()) for dmap in per_symbol_by_date.values()))
        )

        if len(common_dates) < min_samples + 1:
            raise InsufficientExplainabilityDataError(
                f"Insufficient overlapping historical feature observations ({len(common_dates)} dates). "
                f"At least {min_samples + 1} complete dates are required to form a {min_samples}-sample "
                "background dataset without future-data leakage."
            )

        weighted_rows: List[np.ndarray] = []
        for dt in common_dates:
            agg = np.zeros(len(FEATURE_ORDER), dtype=float)
            for sym, w in norm_weights.items():
                agg += w * per_symbol_by_date[sym][dt]
            weighted_rows.append(agg)

        current_date = common_dates[-1]
        x_current = weighted_rows[-1]

        # Strictly prior observations only (no future-data leakage)
        bg_dates = common_dates[:-1]
        bg_pool = np.vstack(weighted_rows[:-1])

        if len(bg_pool) > max_samples:
            indices = np.linspace(0, len(bg_pool) - 1, max_samples, dtype=int)
            bg_matrix = bg_pool[indices]
            sampled_dates = [bg_dates[i] for i in indices]
            sampling_strategy = "deterministic_uniform_stride"
        else:
            bg_matrix = bg_pool
            sampled_dates = bg_dates
            sampling_strategy = "all_prior_observations"

        metadata: Dict[str, Any] = {
            "feature_order": list(FEATURE_ORDER),
            "total_overlapping_dates": len(common_dates),
            "explained_observation_date": current_date.isoformat(),
            "background_pool_size": len(bg_pool),
            "background_sample_count": int(len(bg_matrix)),
            "background_date_start": sampled_dates[0].isoformat(),
            "background_date_end": sampled_dates[-1].isoformat(),
            "sampling_strategy": sampling_strategy,
            "seed": seed,
            "active_symbols": list(norm_weights.keys()),
        }
        return x_current, current_date, bg_matrix, metadata


class ShapExplainer:
    """
    Computes reproducible SHAP feature attributions using shap.KernelExplainer
    over the PortfolioEvaluationModel and historical background dataset.
    """

    def explain(
        self,
        features_by_symbol: Dict[str, List[EngineeredFeatures]],
        weights: Dict[str, float],
        risk_tolerance: str = "Moderate",
        liquidity_score: float = 0.5,
        risk_free_rate: float = 0.05,
        seed: int = 42,
        nsamples: int = 128,
        neutral_threshold: float = NEUTRAL_THRESHOLD,
    ) -> Dict[str, Any]:
        x_current, current_date, bg_matrix, bg_metadata = BackgroundDatasetBuilder.build(
            features_by_symbol=features_by_symbol,
            weights=weights,
            seed=seed,
        )

        model = PortfolioEvaluationModel(
            risk_tolerance=risk_tolerance,
            liquidity_score=liquidity_score,
            risk_free_rate=risk_free_rate,
        )

        np.random.seed(seed)
        explainer = shap.KernelExplainer(model.evaluate, bg_matrix)
        raw_shap = explainer.shap_values(
            x_current.reshape(1, -1),
            nsamples=nsamples,
            silent=True,
        )

        shap_vals = np.asarray(raw_shap, dtype=float).reshape(-1)
        baseline_value = float(np.asarray(explainer.expected_value, dtype=float).reshape(-1)[0])
        evaluated_score = float(model.evaluate(x_current.reshape(1, -1))[0])

        attributions: List[Dict[str, Any]] = []
        feature_values_dict: Dict[str, float] = {}

        for idx, feat_name in enumerate(FEATURE_ORDER):
            val = round(float(x_current[idx]), 6)
            shap_val = round(float(shap_vals[idx]), 6)
            importance = round(abs(shap_val), 6)
            if abs(shap_val) < neutral_threshold:
                direction = "neutral"
            elif shap_val > 0:
                direction = "positive"
            else:
                direction = "negative"

            feature_values_dict[feat_name] = val
            attributions.append(
                {
                    "feature": feat_name,
                    "display_name": FEATURE_DISPLAY_NAMES.get(feat_name, feat_name),
                    "feature_value": val,
                    "shap_value": shap_val,
                    "importance": importance,
                    "direction": direction,
                }
            )

        attributions.sort(key=lambda item: item["importance"], reverse=True)

        positive_contributions = [a for a in attributions if a["direction"] == "positive"]
        negative_contributions = [a for a in attributions if a["direction"] == "negative"]
        feature_importance_ranking = [
            {
                "rank": rank_idx,
                "feature": a["feature"],
                "display_name": a["display_name"],
                "importance": a["importance"],
                "direction": a["direction"],
            }
            for rank_idx, a in enumerate(attributions, start=1)
        ]

        return {
            "explainer_version": EXPLAINER_VERSION,
            "observation_date": current_date.isoformat(),
            "baseline_value": round(baseline_value, 6),
            "evaluated_score": round(evaluated_score, 6),
            "feature_values": feature_values_dict,
            "feature_attributions": attributions,
            "positive_contributions": positive_contributions,
            "negative_contributions": negative_contributions,
            "feature_importance_ranking": feature_importance_ranking,
            "background_metadata": bg_metadata,
            "methodology_note": (
                "SHAP KernelExplainer attributes how each observed technical indicator shifts the "
                "portfolio's evaluation score relative to the historical background baseline. "
                "Contributions reflect evaluation-score sensitivity and do not predict future returns."
            ),
        }
