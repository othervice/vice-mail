-- Stage 27 (decision 0095): a draft deleted as a message.
--
-- draft.deleted_batch: the batch of the action that moved the draft's copy to Trash or Junk or
--   deleted it for good (matched by the draft's Message-ID, whatever list it was deleted from).
--   NULL for every draft that is not deleted. The local row stays while the delete can still be
--   undone, so nothing written is lost: the list of drafts (and with it the restore offer at the
--   next start) and the saves to the server leave it out; undoing the batch, or a failed move,
--   takes the mark off again; writing on gives the draft a new Message-ID and takes it off. Once
--   no operation of the batch is pending any more, the next start drops the row and its files.
--   The table holds only this device's open drafts: lookups by batch scan it.

ALTER TABLE draft ADD COLUMN deleted_batch INTEGER;
