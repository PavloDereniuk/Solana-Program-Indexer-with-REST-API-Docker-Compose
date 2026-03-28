CREATE TABLE IF NOT EXISTS transactions (
  sig         TEXT PRIMARY KEY,
  slot        BIGINT NOT NULL,
  block_time  TIMESTAMPTZ,
  err         JSONB,
  fee         BIGINT,
  signers     TEXT[] NOT NULL DEFAULT '{}',
  raw         JSONB
);

CREATE TABLE IF NOT EXISTS instructions (
  id          SERIAL PRIMARY KEY,
  tx_sig      TEXT NOT NULL REFERENCES transactions(sig) ON DELETE CASCADE,
  ix_index    SMALLINT NOT NULL,
  program_id  TEXT NOT NULL,
  ix_name     TEXT,
  ix_data     JSONB,
  accounts    TEXT[] NOT NULL DEFAULT '{}',
  is_inner    BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS indexer_state (
  id          INTEGER PRIMARY KEY DEFAULT 1,
  last_sig    TEXT,
  last_slot   BIGINT,
  updated_at  TIMESTAMPTZ DEFAULT NOW(),
  -- only one row ever
  CONSTRAINT single_row CHECK (id = 1)
);

-- seed the state row
INSERT INTO indexer_state (id) VALUES (1) ON CONFLICT DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_instructions_tx_sig ON instructions(tx_sig);
CREATE INDEX IF NOT EXISTS idx_instructions_ix_name ON instructions(ix_name);
CREATE INDEX IF NOT EXISTS idx_transactions_slot ON transactions(slot);
CREATE INDEX IF NOT EXISTS idx_transactions_signers ON transactions USING GIN(signers);
