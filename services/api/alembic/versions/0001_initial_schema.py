"""Initial UPI Guard 2.0 PostgreSQL + PostGIS schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-18 19:15:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

from app.db.models import Base

revision: str = "0001_initial_schema"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")

    bind = op.get_bind()
    Base.metadata.create_all(bind=bind)

    # Seed canonical incident categories (idempotent)
    op.execute(
        sa.text(
            """
            INSERT INTO incident_categories
                (id, code, name_en, name_ta, description_en, description_ta, default_severity, is_active)
            VALUES
                (gen_random_uuid(), 'fake_screenshot', 'Fake UPI Payment Screenshot', 'போலி UPI கட்டண ஸ்கிரீன்ஷாட்',
                 'Customer displayed an edited or cropped UPI success screenshot without actual bank credit.',
                 'வங்கி கணக்கில் பணம் வராமல் திருத்தப்பட்ட கட்டண ஸ்கிரீன்ஷாட் காட்டப்பட்டது.', 'elevated', true),
                (gen_random_uuid(), 'not_received', 'Payment Not Received', 'பணம் வரவில்லை',
                 'Customer claimed transfer completed and left before merchant settlement confirmation.',
                 'பணம் அனுப்பியதாக கூறி உறுதிப்படுத்தும் முன் வாடிக்கையாளர் சென்றுவிட்டார்.', 'advisory', true),
                (gen_random_uuid(), 'suspicious_behaviour', 'Suspicious Payment Behaviour', 'சந்தேகத்திற்கிடமான நடத்தை',
                 'Collect request trick, rushed counter exit, or distraction attempt during UPI payment.',
                 'பணம் பெறுவதாகக் கூறி Collect Request அல்லது அவசரப்படுத்தும் முயற்சி.', 'advisory', true),
                (gen_random_uuid(), 'fake_confirmation', 'Fake Payment Confirmation', 'போலி கட்டண உறுதிப்படுத்தல்',
                 'Fake soundbox audio playback or spoofed SMS confirmation shown at the counter.',
                 'போலி சவுண்ட்பாக்ஸ் ஒலி அல்லது போலி SMS காட்டப்பட்டது.', 'elevated', true),
                (gen_random_uuid(), 'qr_swap', 'QR Sticker Swap Attempt', 'QR ஸ்டிக்கர் மாற்றும் முயற்சி',
                 'Attempt to paste an unauthorized QR code sticker over the merchant standee.',
                 'கடையின் QR ஸ்டாண்டீ மீது வேறொரு QR ஸ்டிக்கர் ஒட்டும் முயற்சி.', 'severe', true)
            ON CONFLICT (code) DO NOTHING
            """
        )
    )


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind=bind)
