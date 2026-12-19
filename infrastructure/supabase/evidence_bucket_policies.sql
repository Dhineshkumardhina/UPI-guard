-- UPI Guard 2.0 — Supabase Private Evidence Bucket & Restrictive RLS Policies
-- Apply via Supabase SQL Editor or migration pipeline in staging/production.
-- Guarantees:
--   1. Bucket 'incident-evidence' is strictly PRIVATE (public = false).
--   2. Server-side 5 MB size cap and PNG/JPEG/WebP MIME allow-list enforced at bucket level.
--   3. Direct anonymous or client-JWT reads/writes/deletes are DENIED by RLS.
--      All uploads and downloads MUST use short-lived signed URLs issued by FastAPI
--      after RBAC, tenant-ownership, magic-byte, PII, and ClamAV scan checks.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'incident-evidence',
    'incident-evidence',
    false,
    5242880,
    ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
    public = false,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp'];

-- Ensure RLS is enabled on storage.objects
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Explicitly deny direct public / anon access to incident-evidence
DROP POLICY IF EXISTS "deny_anon_incident_evidence" ON storage.objects;
CREATE POLICY "deny_anon_incident_evidence"
    ON storage.objects
    AS RESTRICTIVE
    FOR ALL
    TO anon
    USING (bucket_id <> 'incident-evidence')
    WITH CHECK (bucket_id <> 'incident-evidence');

-- Explicitly deny direct authenticated client listing/downloading/uploading
-- (service_role bypasses RLS and is used exclusively by the FastAPI backend)
DROP POLICY IF EXISTS "deny_direct_authenticated_incident_evidence" ON storage.objects;
CREATE POLICY "deny_direct_authenticated_incident_evidence"
    ON storage.objects
    AS RESTRICTIVE
    FOR ALL
    TO authenticated
    USING (bucket_id <> 'incident-evidence')
    WITH CHECK (bucket_id <> 'incident-evidence');
