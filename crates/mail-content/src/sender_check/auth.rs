//! What the user's own mail server says about the sender: `Authentication-Results` (RFC 8601),
//! read only where the receiving server wrote it.
//!
//! **Which fields count.** Every relay puts its fields on top of the ones it received, so the
//! fields above the message's own header (the first `From`, `Subject`, `Date`, `Message-ID`,
//! `To`, `MIME-Version`, `Content-Type` or `DKIM-Signature`) were added on the way, and the
//! topmost `Authentication-Results` is the last receiving server's: the user's provider. RFC
//! 8601 (section 5) asks that server to remove fields carrying its own name (authserv-id) from
//! incoming mail, so further fields with the same name (or a name in the same registrable
//! domain, as iCloud's `dmarc.icloud.com` and `spf.icloud.com`) count as well. Fields below
//! the message's own header, and fields of other servers, never count: a sender can write
//! anything there. Without a name (Microsoft 365 writes none) only the topmost field counts.
//!
//! What a sender could still fake: when the provider adds no field at all, the topmost one may
//! come from the sender. That gains nothing, because only failures lead to a warning and a pass
//! never hides another reason.

use super::TraceField;
use super::domain::registrable_domain;

/// Fields a sender writes into the message itself; the trace fields of relays lie above them.
const ORIGIN_FIELDS: &[&str] = &[
    "from",
    "sender",
    "subject",
    "date",
    "message-id",
    "to",
    "cc",
    "mime-version",
    "content-type",
    "dkim-signature",
    "in-reply-to",
    "references",
];

/// Most `Authentication-Results` fields read.
const MAX_FIELDS: usize = 16;

/// A DMARC policy as the domain published it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub(crate) enum Policy {
    /// Not stated in the field.
    Unknown,
    /// `p=none`: the domain does not ask receivers to act.
    None,
    Quarantine,
    Reject,
}

impl Policy {
    fn parse(value: &str) -> Self {
        match value.trim().trim_matches('"').to_ascii_lowercase().as_str() {
            "none" => Self::None,
            "quarantine" | "pct.quarantine" => Self::Quarantine,
            "reject" | "oreject" | "o.reject" | "pct.reject" => Self::Reject,
            _ => Self::Unknown,
        }
    }

    pub(crate) fn enforced(self) -> bool {
        matches!(self, Self::Quarantine | Self::Reject)
    }
}

/// The verdict of the trusted fields about the `From` domain.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Dmarc {
    /// DMARC passed (or Microsoft's `bestguesspass`).
    Pass,
    /// DMARC failed.
    Fail {
        policy: Policy,
        /// The server let the failure pass on purpose: an ARC chain it trusts (forwarding,
        /// mailing lists), `dis=none` against an enforcing policy, Microsoft's `compauth=pass`.
        overridden: bool,
    },
}

/// One `method=result` of a field, with what came with it.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub(crate) struct ResultInfo {
    pub method: String,
    pub result: String,
    /// `ptype.property=value` and other `key=value` (Microsoft's `action`), keys in lower case.
    pub props: Vec<(String, String)>,
    /// The text of its comments.
    pub comments: Vec<String>,
}

impl ResultInfo {
    fn prop(&self, key: &str) -> Option<&str> {
        self.props
            .iter()
            .find(|(k, _)| k == key)
            .map(|(_, v)| v.as_str())
    }

    /// `key=value` pairs inside the comments (`(p=REJECT sp=REJECT dis=NONE)`,
    /// `(policy=reject)`, `(p=reject,d=none,d.eval=none)`), keys in lower case.
    fn comment_pairs(&self) -> Vec<(String, String)> {
        let mut pairs = Vec::new();
        for comment in &self.comments {
            for item in comment.split(|c: char| c.is_whitespace() || c == ',' || c == ';') {
                if let Some((key, value)) = item.split_once('=') {
                    pairs.push((key.to_ascii_lowercase(), value.to_ascii_lowercase()));
                }
            }
        }
        pairs
    }
}

/// One parsed `Authentication-Results` field.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub(crate) struct AuthResults {
    /// The authserv-id, lower case; `None` when the field starts with a result (Microsoft).
    pub server: Option<String>,
    pub results: Vec<ResultInfo>,
}

/// Splits a header value at `separator` outside comments and quoted strings; comments are
/// returned apart from the text.
fn split_value(value: &str) -> Vec<(String, Vec<String>)> {
    let mut segments = Vec::new();
    let mut text = String::new();
    let mut comments = Vec::new();
    let mut comment = String::new();
    let mut depth = 0usize;
    let mut quoted = false;
    let mut chars = value.chars();
    while let Some(c) = chars.next() {
        if quoted {
            match c {
                '\\' => {
                    if let Some(next) = chars.next() {
                        text.push(next);
                    }
                }
                '"' => {
                    quoted = false;
                    text.push('"');
                }
                c => text.push(c),
            }
            continue;
        }
        if depth > 0 {
            match c {
                '\\' => {
                    if let Some(next) = chars.next() {
                        comment.push(next);
                    }
                }
                '(' => {
                    depth += 1;
                    comment.push(c);
                }
                ')' => {
                    depth -= 1;
                    if depth == 0 {
                        comments.push(std::mem::take(&mut comment));
                        text.push(' ');
                    } else {
                        comment.push(c);
                    }
                }
                c => comment.push(c),
            }
            continue;
        }
        match c {
            '(' => depth = 1,
            '"' => {
                quoted = true;
                text.push('"');
            }
            ';' => segments.push((std::mem::take(&mut text), std::mem::take(&mut comments))),
            c if c.is_control() => text.push(' '),
            c => text.push(c),
        }
    }
    if depth > 0 {
        comments.push(comment);
    }
    segments.push((text, comments));
    segments
}

/// Reads one `Authentication-Results` value. Tolerant: what it cannot read is left out.
pub(crate) fn parse_results(value: &str) -> AuthResults {
    let mut segments = split_value(value).into_iter();
    let mut parsed = AuthResults::default();
    let mut pending = Vec::new();
    if let Some((first, comments)) = segments.next() {
        if first.contains('=') {
            // No authserv-id: the field starts with a result (Microsoft 365).
            pending.push((first, comments));
        } else {
            parsed.server = first
                .split_whitespace()
                .next()
                .map(|id| id.trim_end_matches('.').to_ascii_lowercase());
        }
    }
    pending.extend(segments);
    for (text, comments) in pending {
        // Microsoft separates some results with ";" and others only with a space.
        let mut current: Option<ResultInfo> = None;
        for token in text.split_whitespace() {
            let Some((key, value)) = token.split_once('=') else {
                continue;
            };
            let key = key.to_ascii_lowercase();
            let value = value.trim_matches('"').to_owned();
            let is_method =
                !key.contains('.') && !matches!(key.as_str(), "reason" | "action" | "policy");
            match (&mut current, is_method) {
                (Some(info), false) => info.props.push((key, value)),
                (Some(_), true) | (None, true) => {
                    if let Some(done) = current.take() {
                        parsed.results.push(done);
                    }
                    current = Some(ResultInfo {
                        method: key.split('/').next().unwrap_or(&key).to_owned(),
                        result: value.to_ascii_lowercase(),
                        props: Vec::new(),
                        comments: Vec::new(),
                    });
                }
                (None, false) => {}
            }
        }
        if let Some(mut info) = current {
            info.comments = comments;
            parsed.results.push(info);
        }
    }
    parsed
}

/// Whether two authserv-ids name the same provider.
fn same_server(a: &str, b: &str) -> bool {
    a == b
        || matches!(
            (registrable_domain(a), registrable_domain(b)),
            (Some(x), Some(y)) if x == y
        )
}

/// The fields of the receiving server (see the module docs), parsed.
pub(crate) fn trusted_results(trace: &[TraceField]) -> Vec<AuthResults> {
    let boundary = trace
        .iter()
        .position(|field| ORIGIN_FIELDS.contains(&field.name.as_str()))
        .unwrap_or(trace.len());
    let mut fields = trace
        .iter()
        .take(boundary)
        .filter(|field| field.name == "authentication-results")
        .take(MAX_FIELDS)
        .map(|field| parse_results(&field.value));
    let Some(first) = fields.next() else {
        return Vec::new();
    };
    let Some(server) = first.server.clone() else {
        return vec![first];
    };
    let mut trusted = vec![first];
    trusted.extend(fields.filter(|field| {
        field
            .server
            .as_deref()
            .is_some_and(|other| same_server(&server, other))
    }));
    trusted
}

/// The DMARC verdict of the trusted fields for mail from `from_domain` (ASCII, lower case).
/// `None`: no trusted field says anything about DMARC for that domain.
pub(crate) fn dmarc(trace: &[TraceField], from_domain: &str) -> Option<Dmarc> {
    let trusted = trusted_results(trace);
    let all: Vec<&ResultInfo> = trusted.iter().flat_map(|f| &f.results).collect();
    let about_from = |info: &&ResultInfo| {
        info.prop("header.from").is_none_or(|domain| {
            let domain = domain.rsplit('@').next().unwrap_or(domain);
            domain
                .trim_end_matches('.')
                .eq_ignore_ascii_case(from_domain)
        })
    };
    let dmarc: Vec<&ResultInfo> = all
        .iter()
        .copied()
        .filter(|info| info.method == "dmarc")
        .filter(about_from)
        .collect();
    if dmarc
        .iter()
        .any(|info| matches!(info.result.as_str(), "pass" | "bestguesspass"))
    {
        return Some(Dmarc::Pass);
    }
    let failed: Vec<&ResultInfo> = dmarc
        .into_iter()
        .filter(|info| info.result == "fail")
        .collect();
    if failed.is_empty() {
        return None;
    }
    let mut policy = Policy::Unknown;
    let mut disposition = Policy::Unknown;
    for info in &failed {
        let mut take_policy = |value: &str| policy = policy.max(Policy::parse(value));
        if let Some(action) = info.prop("action") {
            take_policy(action);
        }
        if let Some(published) = info.prop("policy.published-domain-policy") {
            take_policy(published);
        }
        if let Some(applied) = info.prop("policy.applied-disposition") {
            disposition = disposition.max(Policy::parse(applied));
        }
        for (key, value) in info.comment_pairs() {
            match key.as_str() {
                "p" | "policy" => take_policy(&value),
                "dis" | "d" => disposition = disposition.max(Policy::parse(&value)),
                _ => {}
            }
        }
    }
    let arc_pass = all
        .iter()
        .any(|info| info.method == "arc" && info.result == "pass")
        || failed.iter().any(|info| {
            info.comment_pairs()
                .iter()
                .any(|(k, v)| k == "arc" && v == "pass")
        });
    let compauth_pass = all.iter().any(|info| {
        info.method == "compauth" && matches!(info.result.as_str(), "pass" | "softpass")
    });
    let overridden = compauth_pass
        || (policy.enforced() && disposition == Policy::None)
        || (arc_pass && !disposition.enforced());
    Some(Dmarc::Fail { policy, overridden })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn field(name: &str, value: &str) -> TraceField {
        TraceField {
            name: name.to_owned(),
            value: value.to_owned(),
        }
    }

    #[test]
    fn values_are_split_outside_comments_and_quotes() {
        let parsed = parse_results(
            "mx.google.com;\r\n       dkim=pass header.i=@example.com header.s=s1 header.b=\"ab;c\";\r\n       \
             spf=pass (google.com: domain of x@example.com designates 1.2.3.4 as permitted sender; ok) smtp.mailfrom=x@example.com;\r\n       \
             dmarc=fail (p=REJECT sp=REJECT dis=NONE) header.from=example.com",
        );
        assert_eq!(parsed.server.as_deref(), Some("mx.google.com"));
        let methods: Vec<(&str, &str)> = parsed
            .results
            .iter()
            .map(|r| (r.method.as_str(), r.result.as_str()))
            .collect();
        assert_eq!(
            methods,
            [("dkim", "pass"), ("spf", "pass"), ("dmarc", "fail")]
        );
        assert_eq!(parsed.results[0].prop("header.b"), Some("ab;c"));
        assert_eq!(parsed.results[2].comments, ["p=REJECT sp=REJECT dis=NONE"]);
        assert_eq!(parsed.results[2].prop("header.from"), Some("example.com"));
    }

    #[test]
    fn microsoft_fields_have_no_server_name() {
        let parsed = parse_results(
            "spf=pass (sender IP is 192.0.2.1) smtp.mailfrom=contoso.com; dkim=pass (signature was verified) \
             header.d=contoso.com;dmarc=fail action=oreject header.from=contoso.com;compauth=fail reason=000",
        );
        assert_eq!(parsed.server, None);
        let dmarc = parsed
            .results
            .iter()
            .find(|r| r.method == "dmarc")
            .expect("dmarc");
        assert_eq!(dmarc.prop("action"), Some("oreject"));
        let compauth = parsed
            .results
            .iter()
            .find(|r| r.method == "compauth")
            .expect("compauth");
        assert_eq!(
            (compauth.result.as_str(), compauth.prop("reason")),
            ("fail", Some("000"))
        );
    }

    #[test]
    fn only_the_receiving_servers_fields_count() {
        let trace = [
            field("delivered-to", ""),
            field("received", ""),
            field(
                "authentication-results",
                "mx.example.net; dmarc=fail (p=reject) header.from=bank.example",
            ),
            field("received", ""),
            // Another server's verdict, still above the message: ignored.
            field(
                "authentication-results",
                "relay.other.example; dmarc=pass header.from=bank.example",
            ),
            field("from", ""),
            // Written by the sender: ignored.
            field(
                "authentication-results",
                "mx.example.net; dmarc=pass header.from=bank.example",
            ),
        ];
        assert_eq!(
            dmarc(&trace, "bank.example"),
            Some(Dmarc::Fail {
                policy: Policy::Reject,
                overridden: false
            })
        );
        // Fields of the same provider under other names count (iCloud).
        let icloud = [
            field("received", ""),
            field(
                "authentication-results",
                "dmarc.icloud.com; dmarc=fail header.from=bank.example",
            ),
            field(
                "authentication-results",
                "dkim-verifier.icloud.com; dkim=fail header.d=bank.example",
            ),
            field(
                "authentication-results",
                "dmarc.icloud.com; dmarc=pass header.from=bank.example",
            ),
            field("subject", ""),
        ];
        assert_eq!(dmarc(&icloud, "bank.example"), Some(Dmarc::Pass));
        // Nothing above the message: nothing to say.
        let forged = [
            field("from", ""),
            field(
                "authentication-results",
                "mx.example.net; dmarc=fail (p=reject) header.from=bank.example",
            ),
        ];
        assert_eq!(dmarc(&forged, "bank.example"), None);
        // A verdict about another domain says nothing about this one.
        assert_eq!(dmarc(&trace, "other.example"), None);
    }

    #[test]
    fn policies_and_overrides() {
        let verdict = |value: &str| {
            dmarc(
                &[field("authentication-results", value), field("from", "")],
                "example.com",
            )
        };
        let fail = |policy, overridden| Some(Dmarc::Fail { policy, overridden });
        assert_eq!(
            verdict(
                "mx.google.com; dmarc=fail (p=QUARANTINE sp=QUARANTINE dis=QUARANTINE) header.from=example.com"
            ),
            fail(Policy::Quarantine, false)
        );
        assert_eq!(
            verdict("mx.google.com; dmarc=fail (p=NONE sp=NONE dis=NONE) header.from=example.com"),
            fail(Policy::None, false)
        );
        // Gmail let it through on purpose (ARC of a forwarder).
        assert_eq!(
            verdict(
                "mx.google.com; arc=pass (i=1 spf=pass spfdomain=fwd.example dkim=pass dkdomain=fwd.example); \
                     dmarc=fail (p=REJECT sp=REJECT dis=NONE) header.from=example.com"
            ),
            fail(Policy::Reject, true)
        );
        assert_eq!(
            verdict(
                "spf=fail smtp.mailfrom=example.com; dmarc=fail action=none header.from=example.com; compauth=fail reason=001"
            ),
            fail(Policy::None, false)
        );
        assert_eq!(
            verdict(
                "spf=fail smtp.mailfrom=example.com; dmarc=fail action=quarantine header.from=example.com; compauth=pass reason=130"
            ),
            fail(Policy::Quarantine, true)
        );
        assert_eq!(
            verdict(
                "mx.example.org; dmarc=fail reason=\"No valid SPF, No valid DKIM\" header.from=example.com (policy=reject)"
            ),
            fail(Policy::Reject, false)
        );
        assert_eq!(
            verdict(
                "mx3.messagingengine.com; dmarc=fail policy.published-domain-policy=reject \
                     policy.applied-disposition=quarantine (p=reject,d=quarantine,d.eval=quarantine) \
                     policy.policy-from=p header.from=example.com"
            ),
            fail(Policy::Reject, false)
        );
        assert_eq!(
            verdict("mx.example.org; dmarc=fail header.from=example.com"),
            fail(Policy::Unknown, false)
        );
        assert_eq!(
            verdict("mx.example.org; dmarc=none header.from=example.com"),
            None
        );
        assert_eq!(
            verdict("mx.example.org; dmarc=temperror header.from=example.com"),
            None
        );
        assert_eq!(
            verdict("spf=pass; dmarc=bestguesspass action=none header.from=example.com"),
            Some(Dmarc::Pass)
        );
        assert_eq!(verdict("mx.example.org; none"), None);
    }

    #[test]
    fn hostile_values_do_not_break_the_reader() {
        for value in [
            "",
            ";;;;",
            "((((((",
            "\"unterminated",
            "x; dmarc",
            "x; =fail",
            "x; dmarc=fail (p=reject",
            &"(".repeat(10_000),
            &"a=b; ".repeat(5_000),
        ] {
            let _ = parse_results(value);
        }
    }
}
