//! Stage 24 (decision 0092): senders the user trusts (synced as `trustedSender`), and what the
//! sender check reads when a message is opened: the user's own addresses, the people the user
//! writes to (`contact.sent` > 0) with their names and contact groups, and the sender's group.

use mail_model::{ContactNameRecord, MAX_TRUSTED_SENDERS, TrustedSender};
use rusqlite::{Connection, OptionalExtension, params};
use serde_json::{Value, json};

use crate::{Store, StoreError};

/// Most correspondents the check reads (those the user wrote to most).
pub const MAX_CHECK_CORRESPONDENTS: u32 = 5_000;

/// A contact the user has written to.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CorrespondentRow {
    /// Normalised address.
    pub address: String,
    /// The contact group (merged addresses share it; otherwise the row's own id).
    pub group: i64,
    /// The name the user gave first, then the names seen in mail.
    pub names: Vec<String>,
}

/// Everything the sender check reads from the database for one sender.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SenderCheckRows {
    /// Addresses of the accounts and identities, as stored.
    pub own_addresses: Vec<String>,
    pub correspondents: Vec<CorrespondentRow>,
    /// The contact group of the sender's address, if it is in the directory.
    pub sender_group: Option<i64>,
    pub trusted: bool,
}

const IS_TRUSTED: &str = "SELECT 1 FROM trusted_sender WHERE address = ?1";

const OWN_ADDRESSES: &str = "SELECT email FROM account UNION SELECT email FROM identity";

/// The partial index `contact_correspondent` holds exactly these rows.
const CORRESPONDENTS: &str = "
    SELECT address_key, coalesce(contact_group, id), user_name, names
    FROM contact WHERE sent > 0
    ORDER BY sent DESC, address_key LIMIT ?1";

const SENDER_GROUP: &str = "SELECT coalesce(contact_group, id) FROM contact WHERE address_key = ?1";

pub(crate) fn check_rows(conn: &Connection, sender: &str) -> Result<SenderCheckRows, StoreError> {
    let own_addresses = conn
        .prepare_cached(OWN_ADDRESSES)?
        .query_map([], |r| r.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?;
    let correspondents = conn
        .prepare_cached(CORRESPONDENTS)?
        .query_map([MAX_CHECK_CORRESPONDENTS], |r| {
            let user_name: Option<String> = r.get(2)?;
            let seen: String = r.get(3)?;
            // A damaged name list costs the names, not the check.
            let seen: Vec<ContactNameRecord> = serde_json::from_str(&seen).unwrap_or_default();
            let names = user_name
                .into_iter()
                .chain(seen.into_iter().map(|n| n.name))
                .collect();
            Ok(CorrespondentRow {
                address: r.get(0)?,
                group: r.get(1)?,
                names,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    let sender_group = conn
        .prepare_cached(SENDER_GROUP)?
        .query_row([sender], |r| r.get(0))
        .optional()?;
    Ok(SenderCheckRows {
        own_addresses,
        correspondents,
        sender_group,
        trusted: is_trusted(conn, sender)?,
    })
}

pub(crate) fn is_trusted(conn: &Connection, address: &str) -> Result<bool, StoreError> {
    Ok(conn
        .prepare_cached(IS_TRUSTED)?
        .query_row([address], |_| Ok(()))
        .optional()?
        .is_some())
}

/// Trusts a normalised address; whether it was not trusted before.
pub(crate) fn trust(conn: &Connection, address: &str, now: i64) -> Result<bool, StoreError> {
    let count: i64 = conn
        .prepare_cached("SELECT count(*) FROM trusted_sender")?
        .query_row([], |r| r.get(0))?;
    if usize::try_from(count).unwrap_or(usize::MAX) >= MAX_TRUSTED_SENDERS {
        return Err(StoreError::InvalidArgument(format!(
            "at most {MAX_TRUSTED_SENDERS} trusted senders"
        )));
    }
    Ok(conn
        .prepare_cached(
            "INSERT OR IGNORE INTO trusted_sender (address, created_at) VALUES (?1, ?2)",
        )?
        .execute(params![address, now])?
        > 0)
}

/// No longer trusts an address; whether it was trusted.
pub(crate) fn untrust(conn: &Connection, address: &str) -> Result<bool, StoreError> {
    Ok(conn
        .prepare_cached("DELETE FROM trusted_sender WHERE address = ?1")?
        .execute([address])?
        > 0)
}

pub(crate) fn trusted(conn: &Connection) -> Result<Vec<TrustedSender>, StoreError> {
    Ok(conn
        .prepare_cached("SELECT address, created_at FROM trusted_sender ORDER BY address")?
        .query_map([], |r| {
            Ok(TrustedSender {
                address: r.get(0)?,
                created_at: r.get(1)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?)
}

/// The settings sync: a `trustedSender` record is `{}` while the address is trusted.
pub(crate) fn synced_content(conn: &Connection, id: &str) -> Result<Option<Value>, StoreError> {
    Ok(conn
        .prepare_cached(IS_TRUSTED)?
        .query_row([id], |_| Ok(json!({})))
        .optional()?)
}

/// Applies a `trustedSender` record (`Some`) or its removal (`None`). Rows changed.
pub(crate) fn apply_synced(
    conn: &Connection,
    id: &str,
    value: Option<&Value>,
    now: i64,
) -> Result<usize, StoreError> {
    match value {
        Some(_) => Ok(conn
            .prepare_cached(
                "INSERT OR IGNORE INTO trusted_sender (address, created_at) VALUES (?1, ?2)",
            )?
            .execute(params![id, now])?),
        None => untrust(conn, id).map(usize::from),
    }
}

impl Store {
    /// What the sender check of one message reads (`sender`: the normalised address).
    pub async fn sender_check_rows(&self, sender: String) -> Result<SenderCheckRows, StoreError> {
        self.read(move |c| check_rows(c, &sender)).await
    }

    /// Trusts a normalised address; whether it was new.
    pub async fn trust_sender(&self, address: String, now: i64) -> Result<bool, StoreError> {
        self.write(move |tx| trust(tx, &address, now)).await
    }

    /// No longer trusts an address; whether it was trusted.
    pub async fn untrust_sender(&self, address: String) -> Result<bool, StoreError> {
        self.write(move |tx| untrust(tx, &address)).await
    }

    pub async fn trusted_senders(&self) -> Result<Vec<TrustedSender>, StoreError> {
        self.read(trusted).await
    }
}

#[cfg(test)]
mod tests {
    use mail_model::ContactNameRecord;
    use tempfile::TempDir;

    use crate::test_support::{db_path, new_account};
    use crate::{Store, StoreOptions};

    async fn store() -> (TempDir, Store) {
        let dir = TempDir::new().expect("dir");
        let store = Store::open(&db_path(&dir), StoreOptions::default()).expect("open");
        (dir, store)
    }

    #[tokio::test]
    async fn trusting_and_untrusting_a_sender() {
        let (_dir, store) = store().await;
        assert!(
            store
                .trust_sender("a@x.example".into(), 5)
                .await
                .expect("trust")
        );
        assert!(
            !store
                .trust_sender("a@x.example".into(), 6)
                .await
                .expect("again")
        );
        let listed = store.trusted_senders().await.expect("list");
        assert_eq!(listed.len(), 1);
        assert_eq!(
            (listed[0].address.as_str(), listed[0].created_at),
            ("a@x.example", 5)
        );
        assert!(
            store
                .sender_check_rows("a@x.example".into())
                .await
                .expect("rows")
                .trusted
        );
        assert!(
            store
                .untrust_sender("a@x.example".into())
                .await
                .expect("untrust")
        );
        assert!(
            !store
                .untrust_sender("a@x.example".into())
                .await
                .expect("again")
        );
        assert!(store.trusted_senders().await.expect("list").is_empty());
        assert!(
            !store
                .sender_check_rows("a@x.example".into())
                .await
                .expect("rows")
                .trusted
        );
    }

    #[tokio::test]
    async fn records_of_the_settings_sync_trust_and_untrust() {
        use crate::settings_sync::{SyncApply, TableWrite};
        let (_dir, store) = store().await;
        let apply = |table| SyncApply {
            kind: "trustedSender".into(),
            id: "service@bank.example".into(),
            expected: None,
            row: None,
            table,
            rekey_from: None,
        };
        let outcome = store
            .apply_sync(vec![apply(TableWrite::Put(serde_json::json!({})))], None)
            .await
            .expect("apply");
        assert!(outcome.kinds.contains("trustedSender"), "{outcome:?}");
        assert_eq!(store.trusted_senders().await.expect("list").len(), 1);
        store
            .apply_sync(vec![apply(TableWrite::Delete)], None)
            .await
            .expect("apply");
        assert!(store.trusted_senders().await.expect("list").is_empty());
        // A local change is captured for the sync.
        assert!(
            store
                .trust_sender("a@b.example".into(), 1)
                .await
                .expect("trust")
        );
    }

    /// 20,000 contacts, 5,000 of them people the user wrote to: the reads of one check stay
    /// small next to the 100 ms a switch of messages may take (decision 0092).
    #[tokio::test]
    async fn the_reads_are_quick_with_a_large_directory() {
        let (_dir, store) = store().await;
        store
            .write(|tx| {
                let mut insert = tx.prepare(
                    "INSERT INTO contact (address_key, local_part, domain, sent, rank, names,
                                          search, updated_at)
                     VALUES (?1, 'x', ?2, ?3, 0, ?4, '', 0)",
                )?;
                for i in 0..20_000 {
                    let names = format!(r#"[{{"name":"Person {i}","count":1,"lastSeen":1}}]"#);
                    insert.execute(rusqlite::params![
                        format!("p{i}@company{i}.example"),
                        format!("company{i}.example"),
                        i64::from(i % 4 == 0),
                        names
                    ])?;
                }
                Ok(())
            })
            .await
            .expect("contacts");
        let start = std::time::Instant::now();
        let rows = store
            .sender_check_rows("p8@company8.example".into())
            .await
            .expect("rows");
        let took = start.elapsed();
        assert_eq!(rows.correspondents.len(), 5_000);
        eprintln!("sender check reads, 5,000 correspondents: {took:?}");
        assert!(took.as_millis() < 100, "{took:?}");
    }

    #[tokio::test]
    async fn the_check_reads_own_addresses_correspondents_and_groups() {
        let (_dir, store) = store().await;
        store
            .insert_account(new_account(1, "max@example.org"))
            .await
            .expect("account");
        let names = |name: &str| {
            serde_json::to_string(&[ContactNameRecord {
                name: name.into(),
                count: 2,
                last_seen: 1,
            }])
            .expect("json")
        };
        let (anna, stranger) = (names("Anna Schmidt"), names("Fremd"));
        store
            .write(move |tx| {
                for (id, key, group, sent, user, names) in [
                    (1, "anna@firma.example", None, 3, None, anna.as_str()),
                    (
                        2,
                        "a.schmidt@privat.example",
                        Some(1),
                        1,
                        Some("Anna S."),
                        "[]",
                    ),
                    (3, "stranger@x.example", None, 0, None, stranger.as_str()),
                    (4, "broken@x.example", None, 1, None, "not json"),
                ] {
                    tx.execute(
                        "INSERT INTO contact (id, address_key, local_part, domain, contact_group,
                                              sent, rank, names, user_name, search, updated_at)
                         VALUES (?1, ?2, 'x', 'x', ?3, ?4, 0, ?5, ?6, '', 0)",
                        rusqlite::params![id, key, group, sent, names, user],
                    )
                    .map(|_| ())
                    .or_else(|err| match err {
                        // `names` must be valid JSON for the table's check; skip the broken one.
                        rusqlite::Error::SqliteFailure(..) => Ok(()),
                        other => Err(crate::StoreError::from(other)),
                    })?;
                }
                Ok(())
            })
            .await
            .expect("contacts");
        let rows = store
            .sender_check_rows("a.schmidt@privat.example".into())
            .await
            .expect("rows");
        assert_eq!(rows.own_addresses, ["max@example.org"]);
        assert_eq!(rows.sender_group, Some(1));
        let listed: Vec<(&str, i64, Vec<&str>)> = rows
            .correspondents
            .iter()
            .map(|c| {
                (
                    c.address.as_str(),
                    c.group,
                    c.names.iter().map(String::as_str).collect(),
                )
            })
            .collect();
        assert_eq!(
            listed,
            [
                ("anna@firma.example", 1, vec!["Anna Schmidt"]),
                ("a.schmidt@privat.example", 1, vec!["Anna S."]),
            ]
        );
        assert_eq!(
            store
                .sender_check_rows("nobody@x.example".into())
                .await
                .expect("rows")
                .sender_group,
            None
        );
    }
}
