//! Stage 29 (decision 0097): the composer's "From" lists the addresses of every account, and
//! choosing one of another account moves the draft there.
//!
//! - **Listing:** [`Compose::sender_accounts`] gives every account in the sidebar's order with
//!   its name, colour, whether it may write and its identities (the default first). Read-only
//!   accounts are listed; the UI shows their addresses without letting them be chosen.
//! - **Moving:** [`Compose::set_sender`] with an identity of another account moves the draft
//!   in one store transaction (`Store::move_draft`): the new account's identity and a new
//!   Message-ID in the new sender's domain, no server copy yet. The old account's queued appends
//!   are cancelled and its copy in the Drafts folder is removed through its outbox; a version
//!   already on its way there is removed when it arrives. The draft's id, text, recipients,
//!   attachments, quote, references, signature choice and send options stay, so the signature
//!   follows the new address unless one was chosen in the draft. The next server save puts it
//!   into the new account's Drafts folder; sending goes through the new account's server and
//!   files the copy in its Sent folder. The original of a reply or forward stays where it is
//!   (`OriginalRef::account`). Refused with `read_only` for a target account without writes and
//!   `send_in_progress` while the draft is being sent or scheduled.

use mail_model::{
    ActionError, CoreError, Draft, DraftError, DraftId, DraftState, IdentityId, SenderAccount,
};

use super::{Compose, random_bytes};
use crate::core::Connector;

impl<C: Connector> Compose<C> {
    /// Every account with its sender addresses, in the sidebar's order (decision 0078).
    pub(crate) async fn sender_accounts(&self) -> Result<Vec<SenderAccount>, CoreError> {
        let mut out = Vec::new();
        for account in self.inner.store.accounts().await? {
            let identities = self.identities(account.id).await?;
            let name = if account.display_name.trim().is_empty() {
                account.email
            } else {
                account.display_name
            };
            out.push(SenderAccount {
                account_id: account.id,
                name,
                color: account.color,
                writes_enabled: account.writes_enabled,
                identities,
            });
        }
        Ok(out)
    }

    /// The draft goes out from `identity`; one of another account moves the draft there (see
    /// the module docs). Emits `draftsChanged` for both accounts.
    pub(crate) async fn set_sender(
        &self,
        id: DraftId,
        identity: IdentityId,
    ) -> Result<Draft, CoreError> {
        let store = &self.inner.store;
        let draft = self.stored(&id).await?;
        if draft.state != DraftState::Editing {
            return Err(CoreError::Draft(DraftError::Sending(id)));
        }
        // The identity's account (a handful of accounts, a few identities each).
        let mut found = None;
        for account in store.accounts().await? {
            if let Some((identity, _)) = store
                .compose_identities(account.id)
                .await?
                .into_iter()
                .find(|(i, _)| i.id == identity)
            {
                found = Some((account, identity));
                break;
            }
        }
        let Some((account, chosen)) = found else {
            return Err(CoreError::Draft(DraftError::NoIdentity(format!(
                "identity {} does not exist",
                identity.0
            ))));
        };
        if account.id != draft.account && !account.writes_enabled {
            return Err(CoreError::Action(ActionError::ReadOnly(account.id)));
        }
        let message_id = if account.id == draft.account {
            // Writing on a draft deleted as a message makes it a new draft (stage 27); a move
            // does that in its own transaction.
            self.revive_if_deleted(&id).await?;
            draft.message_id_header.clone()
        } else {
            mail_content::new_message_id(&chosen.email, random_bytes())
        };
        self.unschedule(&id);
        let (moved, change) = store
            .move_draft(
                id.clone(),
                identity,
                message_id,
                uuid::Uuid::new_v4().to_string(),
            )
            .await?;
        self.inner.outbox.changed(&change);
        if moved.account != draft.account {
            tracing::info!(from = %draft.account, to = %moved.account, "draft moved to another account");
        }
        self.schedule(id, self.inner.config.draft_save_delay);
        self.info(moved).await
    }
}
