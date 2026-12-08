import datetime
from unittest.mock import patch

from app.core.celery_app import celery
from app.core.config import settings
from app.core.instruments import (
    get_all_asset_classes,
    get_all_instruments,
    get_asset_class_for_symbol,
    get_instrument_metadata,
    get_instruments_by_asset_class,
    get_yahoo_supported_symbols,
    load_instruments_config,
)
from app.db.session import get_db
from app.models.engineered_features import EngineeredFeatures
from app.repositories.recommendation_repository import RecommendationRepository


def test_core_config_settings():
    assert settings.PROJECT_NAME
    assert settings.API_V1_STR == "/api/v1"
    assert isinstance(settings.BACKEND_CORS_ORIGINS, list)


def test_celery_app_configuration():
    assert celery.main == "xport"
    assert "app.core.tasks" in celery.conf.include
    assert "daily-market-data-sync" in celery.conf.beat_schedule


def test_instruments_module_helpers():
    config = load_instruments_config(force_reload=True)
    assert "instruments" in config
    assert "asset_classes" in config

    instruments = get_all_instruments()
    assert len(instruments) > 0

    asset_classes = get_all_asset_classes()
    assert "stocks" in asset_classes

    yahoo_symbols = get_yahoo_supported_symbols()
    assert "RELIANCE.NS" in yahoo_symbols
    assert "INR_CASH" not in yahoo_symbols

    meta = get_instrument_metadata(" reliance.ns ")
    assert meta is not None
    assert meta["symbol"] == "RELIANCE.NS"
    assert get_instrument_metadata("UNKNOWN_SYM") is None

    assert get_asset_class_for_symbol("INR_CASH") == "cash"
    assert get_asset_class_for_symbol("UNKNOWN_SYM") == "stocks"

    stocks = get_instruments_by_asset_class("STOCKS")
    assert len(stocks) > 0
    assert all(inst["asset_class"] == "stocks" for inst in stocks)


def test_instruments_fallback_to_default_universe():
    with patch("app.core.instruments._CONFIG_PATHS", []):
        config = load_instruments_config(force_reload=True)
        assert config["version"] == "1.0"
        assert len(config["instruments"]) > 0
    # Restore cached config from disk
    load_instruments_config(force_reload=True)


def test_get_db_generator_closes_session():
    gen = get_db()
    db = next(gen)
    assert db is not None
    try:
        next(gen)
    except StopIteration:
        pass


def test_recommendation_repository_crud(db_session):
    repo = RecommendationRepository(db_session)
    created = repo.create_recommendation(
        symbols={"symbols": ["RELIANCE.NS", "TCS.NS"]},
        task_id="task-123",
        recommendation_id="rec-123",
    )
    assert created.id == "rec-123"
    assert created.task_id == "task-123"
    assert created.status == "PENDING"

    by_id = repo.get_by_id_or_task_id("rec-123")
    assert by_id is not None and by_id.id == "rec-123"

    by_task = repo.get_by_id_or_task_id("task-123")
    assert by_task is not None and by_task.id == "rec-123"

    assert repo.get_by_id_or_task_id("missing-id") is None

    updated = repo.update_recommendation(
        "rec-123",
        status="COMPLETED",
        result_data={"pareto_front": [{"weights": {"RELIANCE.NS": 0.5, "TCS.NS": 0.5}}]},
    )
    assert updated is not None
    assert updated.status == "COMPLETED"
    assert "pareto_front" in updated.result_data

    assert repo.update_recommendation("missing-id", status="FAILED") is None


def test_query_features_across_universe_endpoint(client, db_session):
    db_session.add(
        EngineeredFeatures(
            symbol="TCS.NS",
            date=datetime.date(2026, 9, 15),
            sma_20=3900.0,
            rsi_14=55.0,
        )
    )
    db_session.commit()

    res = client.get("/api/v1/features?symbol=TCS.NS&page=1&page_size=10")
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 1
    assert len(body["data"]) == 1
    assert body["data"][0]["symbol"] == "TCS.NS"

    res_all = client.get("/api/v1/features")
    assert res_all.status_code == 200
    assert res_all.json()["total"] >= 1
