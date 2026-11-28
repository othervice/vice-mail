-- Stage 24 (decision 0092): senders the user trusts.
--
-- trusted_sender (class sync, kind `trustedSender`, like `blocked_sender`): an exact,
--   normalised address (lower case, IDNA domain) the user marked "Trust this sender" in a
--   warning that the sender may not be genuine. The reading pane shows no such warning for it;
--   the check still runs. Not per account: the address is the same person in every account.
--
-- The check itself stores nothing: it runs when a message is opened, from the stored header
-- and the contact directory (`contact.sent` > 0 marks the people the user writes to). The
-- partial index finds those few rows without reading the whole directory.

CREATE TABLE trusted_sender (
  address     TEXT    PRIMARY KEY,                         -- normalised address
  created_at  INTEGER NOT NULL                             -- Unix ms
) STRICT, WITHOUT ROWID;

CREATE INDEX contact_correspondent ON contact(address_key) WHERE sent > 0;

CREATE TRIGGER sync_trusted_sender_insert AFTER INSERT ON trusted_sender BEGIN
  INSERT INTO sync_dirty (kind, id) SELECT k, i FROM (SELECT 'trustedSender' AS k, new.address AS i) AS m
   WHERE m.i IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sync_dirty d WHERE d.kind = m.k AND d.id = m.i);
END;

CREATE TRIGGER sync_trusted_sender_update AFTER UPDATE ON trusted_sender BEGIN
  INSERT INTO sync_dirty (kind, id) SELECT k, i FROM (SELECT 'trustedSender' AS k, new.address AS i UNION SELECT 'trustedSender' AS k, old.address AS i) AS m
   WHERE m.i IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sync_dirty d WHERE d.kind = m.k AND d.id = m.i);
END;

CREATE TRIGGER sync_trusted_sender_delete AFTER DELETE ON trusted_sender BEGIN
  INSERT INTO sync_dirty (kind, id) SELECT k, i FROM (SELECT 'trustedSender' AS k, old.address AS i) AS m
   WHERE m.i IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sync_dirty d WHERE d.kind = m.k AND d.id = m.i);
END;
