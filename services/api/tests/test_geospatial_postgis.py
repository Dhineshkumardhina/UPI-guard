import uuid

import pytest
from httpx import AsyncClient

from tests.test_api_integration import _onboard_merchant


@pytest.mark.asyncio
async def test_postgis_geospatial_correlation_and_cluster_lifecycle(
    client: AsyncClient, admin_user
):
    _, admin_token = admin_user
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # Onboard 2 independent merchants ~300m apart in T. Nagar
    tok_a, _, shop_a = await _onboard_merchant(
        client, "fb-geo-a", "T. Nagar Tea Stall A", 13.0418, 80.2341
    )
    tok_b, _, shop_b = await _onboard_merchant(
        client, "fb-geo-b", "T. Nagar Bakery B", 13.0432, 80.2355
    )
    headers_a = {"Authorization": f"Bearer {tok_a}"}
    headers_b = {"Authorization": f"Bearer {tok_b}"}

    # Both report fake_screenshot within 300m & 1 hour
    for headers, shop_id, lat, lng in [
        (headers_a, shop_a, 13.0418, 80.2341),
        (headers_b, shop_b, 13.0432, 80.2355),
    ]:
        res = await client.post(
            "/api/v1/incidents",
            headers={**headers, "Idempotency-Key": str(uuid.uuid4())},
            json={
                "shop_id": shop_id,
                "category_code": "fake_screenshot",
                "scam_technique": "Edited UPI Success Screen",
                "occurred_at": "2026-12-18T12:30:00Z",
                "amount_paise": 25000,
                "description": "Edited green confirmation screenshot shown with no bank credit.",
                "latitude": lat,
                "longitude": lng,
                "zone_code": "TN-CHN-TNAGAR",
            },
        )
        assert res.status_code == 201

    # Run PostGIS correlation
    corr = await client.post(
        "/api/v1/geo/correlate",
        headers=admin_headers,
        json={
            "center_latitude": 13.0420,
            "center_longitude": 80.2345,
            "max_distance_meters": 1500,
            "time_window_hours": 72,
            "min_independent_merchants": 2,
        },
    )
    assert corr.status_code == 201, corr.text
    geojson = corr.json()
    assert geojson["type"] == "FeatureCollection"
    assert len(geojson["features"]) == 1
    props = geojson["features"][0]["properties"]
    assert props["independent_merchant_count"] == 2
    assert props["incident_count"] == 2
    cluster_id = props["cluster_id"]

    # Merchants can fetch active clusters as privacy-fuzzed GeoJSON
    fetch_res = await client.get(
        "/api/v1/geo/clusters",
        params={"latitude": 13.0420, "longitude": 80.2345, "radius_m": 2000},
        headers=headers_a,
    )
    assert fetch_res.status_code == 200
    assert len(fetch_res.json()["features"]) == 1

    # Admin transitions cluster status -> monitoring (audited)
    upd = await client.patch(
        f"/api/v1/geo/clusters/{cluster_id}/status",
        headers=admin_headers,
        json={"status": "monitoring", "rationale": "Monitoring T. Nagar evening footfall."},
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "monitoring"
