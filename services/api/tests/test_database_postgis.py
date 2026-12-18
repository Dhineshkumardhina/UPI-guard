import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Merchant, Shop


@pytest.mark.asyncio
async def test_postgis_extension_and_spatial_distance(clean_db: AsyncSession):
    ver = (await clean_db.execute(text("SELECT PostGIS_Lib_Version()"))).scalar_one()
    assert ver is not None and len(str(ver)) > 0

    # Verify accurate meters distance between T. Nagar and Pondy Bazaar (~700–1200 m)
    dist = (
        await clean_db.execute(
            text(
                """
                SELECT ST_Distance(
                    ST_SetSRID(ST_MakePoint(80.2341, 13.0418), 4326)::geography,
                    ST_SetSRID(ST_MakePoint(80.2400, 13.0450), 4326)::geography
                )
                """
            )
        )
    ).scalar_one()
    assert 600 < float(dist) < 1000


@pytest.mark.asyncio
async def test_seeded_incident_categories_exist(clean_db: AsyncSession):
    count = (await clean_db.execute(text("SELECT COUNT(*) FROM incident_categories"))).scalar_one()
    assert int(count) >= 5


@pytest.mark.asyncio
async def test_database_check_constraints_enforced(clean_db: AsyncSession):
    merchant = Merchant(
        business_name="Constraint Test Shop",
        owner_name="Test Owner",
        business_category="Grocery",
    )
    clean_db.add(merchant)
    await clean_db.flush()

    bad_shop = Shop(
        merchant_id=merchant.id,
        shop_name="Invalid Radius Shop",
        address_line="123 Market Road",
        locality="T. Nagar",
        city="Chennai",
        district="Chennai",
        state="Tamil Nadu",
        pin_code="600017",
        alert_radius_m=9999,  # Violates CHECK (alert_radius_m IN (1000, 2000, 5000))
    )
    clean_db.add(bad_shop)
    with pytest.raises(IntegrityError):
        await clean_db.commit()
    await clean_db.rollback()
