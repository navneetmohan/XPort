from typing import Any, Dict, List, Optional


class RuleBasedExplainer:
    """
    Independent rule-based explanation engine that converts structured SHAP
    attributions and portfolio context into technical and investor-friendly
    explanations without depending on the SHAP library.
    """

    def __init__(self, neutral_threshold: float = 0.005):
        self.neutral_threshold = neutral_threshold

    @staticmethod
    def _format_feature_value(feature: str, value: float) -> str:
        if feature in ("sma_ratio", "ema_ratio", "daily_return", "rolling_volatility"):
            return f"{value * 100:.2f}%"
        if feature == "rsi_14":
            return f"{value:.1f}"
        return f"{value:.4f}"

    @staticmethod
    def _describe_positive_feature(feature: str, value: float) -> str:
        if feature == "sma_ratio":
            return (
                f"the short-term SMA spread ({value * 100:+.2f}%) showed upward moving-average alignment"
            )
        if feature == "ema_ratio":
            return (
                f"the exponential moving-average spread ({value * 100:+.2f}%) reflected supportive recent trend strength"
            )
        if feature == "rsi_14":
            return (
                f"the 14-day RSI ({value:.1f}) indicated constructive momentum without excessive overbought pressure"
            )
        if feature == "macd_histogram":
            return f"the MACD histogram ({value:+.4f}) reinforced positive momentum"
        if feature == "daily_return":
            return f"the recent portfolio-weighted daily return ({value * 100:+.2f}%) lifted the return component"
        if feature == "rolling_volatility":
            return (
                f"moderate rolling volatility ({value * 100:.2f}%) exerted less risk drag than the historical baseline"
            )
        return f"{feature} ({value:.4f}) contributed positively"

    @staticmethod
    def _describe_negative_feature(feature: str, value: float) -> str:
        if feature == "sma_ratio":
            return f"the SMA spread ({value * 100:+.2f}%) indicated softer medium-term price trend"
        if feature == "ema_ratio":
            return f"the EMA spread ({value * 100:+.2f}%) reflected weaker short-term trend alignment"
        if feature == "rsi_14":
            if value >= 75.0:
                return f"an elevated RSI ({value:.1f}) triggered an overbought risk adjustment"
            return f"subdued RSI momentum ({value:.1f}) weighed on the momentum component"
        if feature == "macd_histogram":
            return f"the MACD histogram ({value:+.4f}) signaled weaker momentum divergence"
        if feature == "daily_return":
            return f"the recent daily return ({value * 100:+.2f}%) reduced the return component"
        if feature == "rolling_volatility":
            return (
                f"recent rolling volatility ({value * 100:.2f}%) increased the risk penalty in the evaluation score"
            )
        return f"{feature} ({value:.4f}) contributed negatively"

    def generate(
        self,
        feature_attributions: List[Dict[str, Any]],
        baseline_value: float,
        evaluated_score: float,
        portfolio_context: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, str]:
        """
        Convert SHAP attribution records into deterministic technical and
        investor-friendly explanations without contradictory or predictive claims.
        """
        ranked = sorted(
            feature_attributions,
            key=lambda item: abs(float(item.get("shap_value", 0.0))),
            reverse=True,
        )

        positives: List[Dict[str, Any]] = []
        negatives: List[Dict[str, Any]] = []
        neutrals: List[Dict[str, Any]] = []

        for item in ranked:
            shap_val = float(item.get("shap_value", 0.0))
            if abs(shap_val) < self.neutral_threshold:
                neutrals.append(item)
            elif shap_val > 0:
                positives.append(item)
            else:
                negatives.append(item)

        ctx = portfolio_context or {}
        risk_tolerance = ctx.get("risk_tolerance", "Moderate")
        expected_return = ctx.get("expected_return")
        volatility = ctx.get("volatility")
        liquidity_score = ctx.get("liquidity_score")

        # --- 1. Technical Explanation ---
        score_delta = evaluated_score - baseline_value
        delta_dir = "above" if score_delta >= 0 else "below"
        tech_parts: List[str] = [
            (
                f"The selected portfolio achieved an evaluation score of {evaluated_score:.4f}, "
                f"which is {abs(score_delta):.4f} {delta_dir} the historical background baseline ({baseline_value:.4f})."
            )
        ]

        if positives:
            top_pos_strs = [
                f"{p.get('display_name', p['feature'])} "
                f"(value={self._format_feature_value(p['feature'], float(p['feature_value']))}, "
                f"SHAP={float(p['shap_value']):+.4f})"
                for p in positives[:3]
            ]
            tech_parts.append("Primary positive score drivers: " + "; ".join(top_pos_strs) + ".")
        else:
            tech_parts.append("No features exhibited a material positive contribution above the neutrality threshold.")

        if negatives:
            top_neg_strs = [
                f"{n.get('display_name', n['feature'])} "
                f"(value={self._format_feature_value(n['feature'], float(n['feature_value']))}, "
                f"SHAP={float(n['shap_value']):+.4f})"
                for n in negatives[:3]
            ]
            tech_parts.append("Primary negative score drivers: " + "; ".join(top_neg_strs) + ".")
        else:
            tech_parts.append("No features exhibited a material negative contribution above the neutrality threshold.")

        if neutrals:
            neutral_names = [n.get("display_name", n["feature"]) for n in neutrals]
            tech_parts.append(
                f"Features with negligible/neutral attribution (|SHAP| < {self.neutral_threshold:.3f}): "
                + ", ".join(neutral_names)
                + "."
            )

        tech_parts.append(
            "Note: SHAP attributions quantify feature sensitivity within the portfolio evaluation model "
            "and do not imply causal return guarantees."
        )

        # --- 2. Investor-Friendly Explanation ---
        inv_parts: List[str] = []
        if expected_return is not None and volatility is not None:
            liq_text = (
                f" and a liquidity score of {float(liquidity_score):.2f}"
                if liquidity_score is not None
                else ""
            )
            inv_parts.append(
                f"This portfolio was selected for a {risk_tolerance} risk profile with an estimated "
                f"annualized return of {float(expected_return) * 100:.1f}%, volatility of "
                f"{float(volatility) * 100:.1f}%{liq_text}."
            )
        else:
            inv_parts.append(
                f"This portfolio was evaluated against your {risk_tolerance} risk profile using recent market indicators."
            )

        if positives:
            pos_phrases = [
                self._describe_positive_feature(p["feature"], float(p["feature_value"]))
                for p in positives[:2]
            ]
            inv_parts.append(
                "The portfolio's evaluation score was supported because " + " and ".join(pos_phrases) + "."
            )

        if negatives:
            neg_phrases = [
                self._describe_negative_feature(n["feature"], float(n["feature_value"]))
                for n in negatives[:2]
            ]
            inv_parts.append(
                "On the other hand, " + " and ".join(neg_phrases) + ", which tempered the overall score."
            )

        if not positives and not negatives:
            inv_parts.append(
                "Observed market indicators were closely aligned with historical averages, resulting in a neutral evaluation score."
            )

        inv_parts.append(
            "These observations describe how recent market conditions influenced this portfolio's score and do not guarantee future performance."
        )

        return {
            "technical_explanation": " ".join(tech_parts),
            "investor_explanation": " ".join(inv_parts),
        }
