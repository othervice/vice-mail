//! Schema migrations, forward only. The schema version is SQLite's `user_version`, managed by
//! `rusqlite_migration`. Append new migrations at the end; never edit or reorder old ones.

use rusqlite_migration::{M, Migrations};

pub(crate) const MIGRATIONS: &[M<'static>] = &[
    // Stage 1: key-value settings.
    M::up(include_str!("../migrations/0001_setting.sql")),
    // Stage 2: accounts, identities, mailboxes, message headers and locations.
    M::up(include_str!("../migrations/0002_mail.sql")),
    // Stage 3: body references, prefetch index, remote-content allowlist (decision 0009).
    M::up(include_str!("../migrations/0003_body.sql")),
    // Stage 4: the outbox (decision 0012).
    M::up(include_str!("../migrations/0004_operation.sql")),
    // Stage 7: full-text index, threads, account groups, hidden accounts (decision 0013).
    M::up(include_str!("../migrations/0005_search_threads.sql")),
    // Stage 5: drafts, sends in the outbox, contacts, signatures (decision 0018).
    M::up(include_str!("../migrations/0006_compose.sql")),
    // Stage 9: categories, sender rules, snoozes, pins, tasks, local rules (decision 0020).
    M::up(include_str!("../migrations/0007_inbox.sql")),
    // Stage 12: AI access over MCP: switch, shared accounts, clients, access log (decision 0021).
    M::up(include_str!("../migrations/0008_mcp.sql")),
    // Stage 11: settings sync records, change capture, device state (decisions 0014, 0022).
    M::up(include_str!("../migrations/0009_settings_sync.sql")),
    // Stage 10: several HTML signatures, templates, default signatures per identity, merged
    // contacts and dismissed duplicate pairs (decision 0023).
    M::up(include_str!("../migrations/0010_composer.sql")),
    // Stage 13: AI request log and dismissed open-reply hints (decision 0024).
    M::up(include_str!("../migrations/0011_ai.sql")),
    // Stage 7: saved searches (synced) and recent searches (device) (decision 0026).
    M::up(include_str!("../migrations/0012_saved_searches.sql")),
    // Stage 16: reading list, mailbox favourites and colours, blocked senders, templates with
    // recipients, read receipts (decision 0033).
    M::up(include_str!("../migrations/0013_feature_parity.sql")),
    // Stage 14: Gmail over IMAP: message id and labels per message, Gmail seen at login
    // (decision 0034).
    M::up(include_str!("../migrations/0014_gmail.sql")),
    // Stage 16: pinned attachments (decision 0036).
    M::up(include_str!("../migrations/0015_attachment_pins.sql")),
    // Security review F1: server changes from the settings sync wait for the user (decision
    // 0040).
    M::up(include_str!("../migrations/0016_account_server_change.sql")),
    // Stage 14, block D: JMAP accounts and the JMAP adapter's UID map (decision 0041).
    M::up(include_str!("../migrations/0017_jmap.sql")),
    // Audit 24.11.2026: drafts of other programs whose original stays in the Drafts folder.
    M::up(include_str!("../migrations/0018_draft_kept_original.sql")),
    // Audit 24.11.2026: folders renamed and deleted through the outbox.
    M::up(include_str!("../migrations/0019_folder_changes.sql")),
    // Stage 17, block B: every address a contact, kinds, notes, pictures (decision 0050).
    M::up(include_str!("../migrations/0020_contacts_view.sql")),
    // Stage 19, block C: contact groups, synchronised (decision 0056). The numbers 0021 and 0023
    // are not used.
    M::up(include_str!("../migrations/0022_contact_lists.sql")),
    // Stage 20, task B: reminders when no reply comes (decision 0059).
    M::up(include_str!("../migrations/0024_follow_up.sql")),
    // Stage 20, task C: the attachments of stored bodies, for the view across accounts
    // (decision 0060).
    M::up(include_str!("../migrations/0025_attachment_index.sql")),
    // Stage 19, task A: sort keys of every location and their indexes (decision 0061). Uses the
    // functions of `sort_keys`, registered on the write connection before migrating.
    M::up(include_str!("../migrations/0026_list_sort.sql")),
    // Stage 21: "Mark folder as read" as an operation of its own (decision 0063).
    M::up(include_str!("../migrations/0027_mark_mailbox.sql")),
    // Stage 22: no contact pictures; their table and sync records go (decision 0072).
    M::up(include_str!("../migrations/0028_no_contact_pictures.sql")),
    // Stage 22: the trigram index for search inside words (decision 0074).
    M::up(include_str!("../migrations/0029_search_substrings.sql")),
    // Stage 22, item 6: the learning spam filter, class Device (decision 0077).
    M::up(include_str!("../migrations/0031_spam_filter.sql")),
    // Stage 22: the user's order of the accounts (decision 0078).
    M::up(include_str!("../migrations/0032_account_order.sql")),
    // Stage 24: trusted senders (synced) for the sender check (decision 0092).
    M::up(include_str!("../migrations/0033_trusted_sender.sql")),
    // Stage 27: a draft deleted as a message keeps its row, marked, until the delete is final
    // (decision 0095).
    M::up(include_str!("../migrations/0034_deleted_drafts.sql")),
    // Stage 28: a signature's kind, editor or HTML (decision 0096).
    M::up(include_str!("../migrations/0035_signature_kind.sql")),
];

/// All migrations this build knows.
pub(crate) fn migrations() -> Migrations<'static> {
    Migrations::from_slice(MIGRATIONS)
}

/// Newest schema version this build knows (`user_version` after all migrations).
pub const SCHEMA_VERSION: usize = MIGRATIONS.len();

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrations_are_valid() {
        // Like `Migrations::validate`, on a connection with the store's SQL functions (0026).
        let mut conn = rusqlite::Connection::open_in_memory().expect("open");
        crate::sort_keys::register(&conn).expect("functions");
        migrations()
            .to_latest(&mut conn)
            .expect("migrations apply to an empty database");
    }
}
