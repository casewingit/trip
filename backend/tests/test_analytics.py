"""GA4 / Microsoft Clarity IDs are validated on the server and exposed via /api/bootstrap."""
import pytest


def analytics(api):
    resp = api.get("/api/bootstrap")
    assert resp.status_code == 200
    return resp.json()["analytics"]


def test_bootstrap_analytics_empty_by_default(api, monkeypatch):
    monkeypatch.delenv("GA4_MEASUREMENT_ID", raising=False)
    monkeypatch.delenv("CLARITY_PROJECT_ID", raising=False)
    assert analytics(api) == {"ga4_measurement_id": None, "clarity_project_id": None}


def test_bootstrap_analytics_valid_ids(api, monkeypatch):
    monkeypatch.setenv("GA4_MEASUREMENT_ID", " G-AB12CD34EF ")
    monkeypatch.setenv("CLARITY_PROJECT_ID", "abc123xyz")
    assert analytics(api) == {"ga4_measurement_id": "G-AB12CD34EF", "clarity_project_id": "abc123xyz"}


@pytest.mark.parametrize(
    "ga4",
    ["UA-12345-1", "G-", "G-abc<script>", "G-" + "A" * 21, "g-ABC"],
)
def test_bootstrap_rejects_invalid_ga4(api, monkeypatch, ga4):
    monkeypatch.setenv("GA4_MEASUREMENT_ID", ga4)
    assert analytics(api)["ga4_measurement_id"] is None


@pytest.mark.parametrize("clarity", ["abc-123", "a" * 25, "abc 123", "x\"><script>"])
def test_bootstrap_rejects_invalid_clarity(api, monkeypatch, clarity):
    monkeypatch.setenv("CLARITY_PROJECT_ID", clarity)
    assert analytics(api)["clarity_project_id"] is None


def test_privacy_policy_mentions_analytics(api):
    resp = api.get("/api/policies/privacy")
    assert resp.status_code == 200
    text = str(resp.json())
    assert "Google Analytics 4" in text
    assert "Microsoft Clarity" in text
