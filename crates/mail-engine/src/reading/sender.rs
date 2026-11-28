//! Stage 24 (decision 0092): the sender check of the reading pane, and trusting a sender.
//!
//! The check runs whenever a message is opened (no migration of stored mail, no work at sync
//! time): the rules are `mail_content::check_sender` over the header fields already parsed for
//! the view, the user's own addresses and the people the user writes to. It needs no network.
//! While only the list's data is stored (the body is being fetched), it checks the name and the
//! domain; the server's verdict follows with the body.

use mail_content::{Correspondent, SenderContext, SenderFacts, TraceField, normalize_address};
use mail_model::{Address, CoreError, CoreEvent, SenderCheck, TrustedSender};

use super::{Reading, blocking};
use crate::AppCore;
use crate::core::Connector;
use crate::parity::sender_address;

impl<C: mail_model::MailConnector + 'static> Reading<C> {
    /// The check of a message from `from` with these header fields. `None` without a usable
    /// sender address.
    pub(crate) async fn sender_check(
        &self,
        from: Option<&Address>,
        trace: Vec<TraceField>,
        mailing_list: bool,
    ) -> Result<Option<SenderCheck>, CoreError> {
        let Some(from) = from.cloned() else {
            return Ok(None);
        };
        let Some(key) = normalize_address(&from.email).map(|a| a.key) else {
            return Ok(None);
        };
        let rows = self.store.sender_check_rows(key).await?;
        let context = SenderContext {
            own_addresses: rows
                .own_addresses
                .iter()
                .filter_map(|a| normalize_address(a))
                .map(|a| a.key)
                .collect(),
            correspondents: rows
                .correspondents
                .into_iter()
                .map(|c| Correspondent {
                    address: c.address,
                    group: c.group,
                    names: c.names,
                })
                .collect(),
            sender_group: rows.sender_group,
            trusted: rows.trusted,
        };
        blocking(move || {
            let facts = SenderFacts {
                from: &from,
                trace: &trace,
                mailing_list,
            };
            mail_content::check_sender(&facts, &context)
        })
        .await
    }
}

impl<C: Connector> AppCore<C> {
    /// Trusts a sender: the reading pane no longer warns that this exact address may not be
    /// genuine (synced). Returns all trusted senders. `invalid_argument` for something that is
    /// not an address, or beyond [`mail_model::MAX_TRUSTED_SENDERS`].
    pub async fn trust_sender(&self, address: String) -> Result<Vec<TrustedSender>, CoreError> {
        let address = sender_address(&address)?;
        let store = self.store_ref()?;
        if store.trust_sender(address, self.now_ms()).await? {
            tracing::info!("a sender is trusted now");
            self.emit_event(CoreEvent::ContactsChanged);
        }
        Ok(store.trusted_senders().await?)
    }

    /// No longer trusts a sender. Returns all trusted senders.
    pub async fn untrust_sender(&self, address: String) -> Result<Vec<TrustedSender>, CoreError> {
        let address = sender_address(&address)?;
        let store = self.store_ref()?;
        if store.untrust_sender(address).await? {
            self.emit_event(CoreEvent::ContactsChanged);
        }
        Ok(store.trusted_senders().await?)
    }

    pub async fn list_trusted_senders(&self) -> Result<Vec<TrustedSender>, CoreError> {
        Ok(self.store_ref()?.trusted_senders().await?)
    }
}
