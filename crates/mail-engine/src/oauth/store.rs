//! The refresh token in the system keychain, under the account's keychain reference
//! (`oauth:<provider>:<account>`). Only the refresh token is kept; access tokens live in
//! memory and are fetched again after a restart.
//!
//! The entry is JSON: `{"v":1,"refreshToken":"<first piece>","pieces":n}`. Windows Credential
//! Manager keeps at most 2,560 bytes per entry (1,280 UTF-16 characters, how keyring stores
//! text), and providers do not promise a length for refresh tokens, so a long token is split:
//! the first piece in the entry itself, the others in entries of their own (at most
//! [`MAX_PIECES`] entries in all). Deleting the account's entry deletes the pieces too
//! (`Credentials::delete`).
//!
//! The other pieces lie in one of two sets, `<reference>#1`, `#2`, … or `<reference>#b1`,
//! `#b2`, …; `"set":1` in the entry (then `"v":2`, so an older version refuses it instead of
//! mixing pieces) names the second. A new token goes into the set the entry does not use and
//! the entry is switched last, so an interrupted write leaves the earlier token readable.

use mail_model::{CoreError, OAuthError, Secret};
use serde::{Deserialize, Serialize};

use crate::credentials::{CredentialRef, Credentials, PieceSet};

/// Characters per piece; with the JSON around it well below Windows' 1,280.
const PIECE_CHARS: usize = 1000;
/// Longest refresh token stored: 8 pieces of 1,000 characters.
pub(crate) const MAX_PIECES: usize = 8;

#[derive(Serialize, Deserialize)]
struct Entry {
    v: u32,
    #[serde(rename = "refreshToken")]
    refresh_token: String,
    pieces: usize,
    /// Which [`PieceSet`] holds the other pieces; missing: the first (the only one up to 0.1.8).
    #[serde(default, skip_serializing_if = "PieceSet::is_first")]
    set: PieceSet,
}

impl Entry {
    fn is_valid(&self) -> bool {
        let version = if self.set.is_first() { 1 } else { 2 };
        self.v == version && (1..=MAX_PIECES).contains(&self.pieces)
    }
}

/// Splits `text` into pieces of at most [`PIECE_CHARS`] characters (on character bounds).
fn split(text: &str) -> Vec<String> {
    let chars: Vec<char> = text.chars().collect();
    chars
        .chunks(PIECE_CHARS)
        .map(|chunk| chunk.iter().collect())
        .collect()
}

/// Stores the refresh token of `key`, replacing an earlier one. The pieces go first, into the
/// set the earlier token does not use, the entry itself last: until then the earlier token
/// stays complete. Fails without writing if the earlier entry cannot be read.
pub(crate) async fn save(
    credentials: &Credentials,
    key: &CredentialRef,
    refresh_token: &Secret<String>,
) -> Result<(), CoreError> {
    let pieces = split(refresh_token.expose_secret());
    if pieces.is_empty() || pieces.len() > MAX_PIECES {
        return Err(OAuthError::Failed(format!(
            "the provider's refresh token is {} characters long; at most {} can be stored",
            refresh_token.expose_secret().chars().count(),
            PIECE_CHARS * MAX_PIECES
        ))
        .into());
    }
    let earlier = credentials
        .get_raw(key)
        .await?
        .and_then(|text| serde_json::from_str::<Entry>(text.expose_secret()).ok());
    let set = match earlier {
        Some(entry) if entry.pieces > 1 => entry.set.other(),
        _ => PieceSet::First,
    };
    for (n, piece) in pieces.iter().enumerate().skip(1) {
        credentials
            .set_raw(&key.piece(set, n), Secret::new(piece.clone()))
            .await?;
    }
    let first = pieces.first().cloned().unwrap_or_default();
    let entry = Entry {
        v: if set.is_first() { 1 } else { 2 },
        refresh_token: first,
        pieces: pieces.len(),
        set,
    };
    let json = serde_json::to_string(&entry)
        .map_err(|err| CoreError::Internal(format!("sign-in entry: {err}")))?;
    credentials.set_raw(key, Secret::new(json)).await?;
    // Pieces of the token from before, and of an interrupted write.
    let leftover = (1..MAX_PIECES)
        .map(|n| (set.other(), n))
        .chain((pieces.len()..MAX_PIECES).map(|n| (set, n)));
    for (set, n) in leftover {
        if let Err(err) = credentials.delete_raw(&key.piece(set, n)).await {
            tracing::debug!(error = %err, "an old piece of a sign-in could not be removed");
        }
    }
    Ok(())
}

/// The stored refresh token of `key`, `None` if this device has none (an account taken over
/// from the settings sync, or one whose sign-in was removed).
pub(crate) async fn load(
    credentials: &Credentials,
    key: &CredentialRef,
) -> Result<Option<Secret<String>>, CoreError> {
    let Some(text) = credentials.get_raw(key).await? else {
        return Ok(None);
    };
    let unreadable = || {
        CoreError::from(OAuthError::SignInRequired(
            "the stored sign-in is unreadable".into(),
        ))
    };
    let entry: Entry = serde_json::from_str(text.expose_secret()).map_err(|_| unreadable())?;
    if !entry.is_valid() {
        return Err(unreadable());
    }
    let mut token = entry.refresh_token;
    for n in 1..entry.pieces {
        let piece = credentials
            .get_raw(&key.piece(entry.set, n))
            .await?
            .ok_or_else(unreadable)?;
        token.push_str(piece.expose_secret());
    }
    Ok(Some(Secret::new(token)))
}

#[cfg(test)]
mod tests {
    use mail_model::{AccountId, OAuthProvider};

    use super::*;
    use crate::credentials::{MemorySecretStore, SecretStore};

    /// Lets this many writes through, then refuses every further one.
    struct BreaksAfter {
        inner: std::sync::Arc<MemorySecretStore>,
        writes: std::sync::Mutex<usize>,
    }

    impl SecretStore for BreaksAfter {
        fn set(&self, key: &CredentialRef, secret: &Secret<String>) -> Result<(), CoreError> {
            {
                let mut left = self.writes.lock().expect("lock");
                *left = left
                    .checked_sub(1)
                    .ok_or_else(|| CoreError::Keychain("injected".into()))?;
            }
            self.inner.set(key, secret)
        }

        fn get(&self, key: &CredentialRef) -> Result<Option<Secret<String>>, CoreError> {
            self.inner.get(key)
        }

        fn delete(&self, key: &CredentialRef) -> Result<bool, CoreError> {
            self.inner.delete(key)
        }
    }

    fn oauth_key() -> CredentialRef {
        CredentialRef::for_oauth_account(
            OAuthProvider::Microsoft,
            AccountId::from_uuid(uuid::Uuid::new_v4()),
        )
    }

    async fn loaded(credentials: &Credentials, key: &CredentialRef) -> String {
        let token = load(credentials, key).await.expect("load").expect("some");
        token.expose_secret().clone()
    }

    #[tokio::test]
    async fn an_interrupted_save_leaves_the_earlier_token() {
        let memory = std::sync::Arc::new(MemorySecretStore::new());
        let credentials = Credentials::from_arc(memory.clone());
        let key = oauth_key();
        let mut stored = "a".repeat(2500);
        save(&credentials, &key, &Secret::new(stored.clone()))
            .await
            .expect("save");
        // Twice, so both sets are the earlier one once.
        for next in ["b", "c"] {
            let next = next.repeat(2600);
            // Two pieces and the entry: three writes; each may be the one that fails.
            for writes in 0..3 {
                let broken = Credentials::new(BreaksAfter {
                    inner: memory.clone(),
                    writes: writes.into(),
                });
                assert!(
                    save(&broken, &key, &Secret::new(next.clone()))
                        .await
                        .is_err()
                );
                assert_eq!(loaded(&credentials, &key).await, stored, "{writes} writes");
            }
            save(&credentials, &key, &Secret::new(next.clone()))
                .await
                .expect("save");
            assert_eq!(loaded(&credentials, &key).await, next);
            assert_eq!(memory.len(), 3, "no pieces left behind");
            stored = next;
        }
        // Removing the account removes the pieces of either set.
        save(&credentials, &key, &Secret::new("d".repeat(2500)))
            .await
            .expect("save");
        assert!(credentials.delete(&key).await.expect("delete"));
        assert!(memory.is_empty());
    }

    #[tokio::test]
    async fn a_token_in_the_layout_of_earlier_versions_is_read_and_replaced() {
        let memory = std::sync::Arc::new(MemorySecretStore::new());
        let credentials = Credentials::from_arc(memory.clone());
        let key = oauth_key();
        let named = |suffix: &str| CredentialRef::parse(&format!("{key}{suffix}")).expect("ref");
        for (suffix, text) in [
            ("", r#"{"v":1,"refreshToken":"one-","pieces":3}"#),
            ("#1", "two-"),
            ("#2", "three"),
        ] {
            memory
                .set(&named(suffix), &Secret::new(text.to_owned()))
                .expect("old entry");
        }
        assert_eq!(loaded(&credentials, &key).await, "one-two-three");
        let long = "n".repeat(1500);
        save(&credentials, &key, &Secret::new(long.clone()))
            .await
            .expect("save");
        assert_eq!(loaded(&credentials, &key).await, long);
        assert!(memory.contains(&named("#b1")));
        assert!(!memory.contains(&named("#1")) && !memory.contains(&named("#2")));
    }

    #[tokio::test]
    async fn long_tokens_are_stored_in_pieces_and_deleted_with_the_entry() {
        let store = std::sync::Arc::new(MemorySecretStore::new());
        let credentials = Credentials::from_arc(store.clone());
        let key = CredentialRef::for_oauth_account(
            OAuthProvider::Microsoft,
            AccountId::from_uuid(uuid::Uuid::new_v4()),
        );

        let short = Secret::new("M.R3_short".to_owned());
        save(&credentials, &key, &short).await.expect("save");
        assert_eq!(store.len(), 1);
        let loaded = load(&credentials, &key).await.expect("load").expect("some");
        assert_eq!(loaded.expose_secret(), "M.R3_short");

        // 2,500 characters: three entries, each below Windows' limit.
        let long = Secret::new("x".repeat(1200) + &"y".repeat(1300));
        save(&credentials, &key, &long).await.expect("save long");
        assert_eq!(store.len(), 3);
        assert!(store.longest() < 1280, "{}", store.longest());
        let loaded = load(&credentials, &key).await.expect("load").expect("some");
        assert_eq!(loaded.expose_secret(), long.expose_secret());

        // Shorter again: the old pieces go.
        save(&credentials, &key, &short).await.expect("save");
        assert_eq!(store.len(), 1);

        save(&credentials, &key, &long).await.expect("save long");
        assert!(credentials.delete(&key).await.expect("delete"));
        assert!(store.is_empty());

        let huge = Secret::new("z".repeat(PIECE_CHARS * MAX_PIECES + 1));
        assert!(save(&credentials, &key, &huge).await.is_err());
        assert!(store.is_empty());

        // A password consumer never gets the sign-in entry.
        save(&credentials, &key, &short).await.expect("save");
        assert!(credentials.get(&key).await.is_err());
    }
}
