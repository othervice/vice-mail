-- Stage 28 (decision 0096): HTML signatures.
--
-- signature.kind: how the signature is written. 'editor' (every signature so far): `html` is
--   editor HTML of the outgoing mail allowlist. 'html': `html` is HTML source cleaned with the
--   wider allowlist of HTML signatures (tables, inline CSS with colours and fonts, its own
--   images as `cid:`), sent as it is. Synced as `kind: "html"` in a record of format 2, which
--   older versions leave alone; an editor signature's record keeps format 1.

ALTER TABLE signature ADD COLUMN kind TEXT NOT NULL DEFAULT 'editor'
  CHECK (kind IN ('editor', 'html'));
