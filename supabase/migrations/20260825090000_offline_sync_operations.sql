-- Idempotency ledger for mutations replayed from the browser offline outbox.
-- The service role is the only role allowed to write this ledger; the actual
-- business mutation still runs through the authenticated user's RLS session.
CREATE TABLE IF NOT EXISTS offline_sync_operations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  client_mutation_id UUID NOT NULL,
  operation TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing', 'accepted', 'rejected', 'failed')),
  result JSONB,
  error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, client_mutation_id)
);

ALTER TABLE offline_sync_operations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE offline_sync_operations FROM anon, authenticated;
GRANT ALL ON TABLE offline_sync_operations TO service_role;

CREATE INDEX IF NOT EXISTS offline_sync_operations_farm_status_idx
  ON offline_sync_operations (farm_id, status, updated_at DESC);
