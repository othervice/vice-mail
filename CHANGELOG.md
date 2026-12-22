# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.9] - 2026-12-22

A bug-fix release after a review of the whole code.

### Fixed

Writing and sending:

- Pressing Enter soon after typing an address could add an earlier suggestion instead of what you
  typed. Suggestions now always belong to the current text, and a complete address you typed wins.
- Sending waits for files that are still being added, for the members of a contact group and for a
  change of the sender. If one of them fails, nothing is sent and the composer says why. Before, the
  mail could go out without the file or the group, or from the previous address.
- Text typed in the last seconds before closing a window, quitting or restarting for an update is
  saved. A composer whose text could not be saved stays open instead of closing.
- A send or close that finishes late no longer closes a composer you opened meanwhile.
- Drafts that were moved to another account, deleted or already sent no longer come back in the
  Drafts folder after a lost connection. A draft copy that can't be removed is reported.
- JMAP accounts: an unclear answer of the server to a send no longer sends the mail a second time.

Getting mail:

- "Too many connections" and other temporary refusals no longer count as a wrong password: the
  account keeps trying instead of stopping. After a password change at the provider, the app no
  longer repeats the refused login every minute.
- Mail could stay hidden in a folder when the server refused a move for a moment. Such mail is
  found again, also in existing installations.
- A single message the server can't deliver no longer stops the other folders.
- A full mailbox is reported at once. Moving messages between accounts no longer blocks sending.

Reading and organising:

- Keys pressed in a confirmation dialog no longer act on the message behind it.
- "Move to…" and tags work for every message of a conversation. In the unified inbox and search, a
  missing archive or trash folder is asked for instead of being ignored. A failed "Undo" is shown.

Settings sync, AI and updates:

- Joining the settings sync could remove the offline copies of an account's mail at the next start.
  They are kept now, and missing ones are loaded again. Mail on the server was never affected.
- An older app version no longer overwrites synced settings written by a newer one (from this
  version on). A server change is only applied as it was shown to you.
- An interrupted save of a long sign-in token no longer signs you out. AI access keeps working after
  an account was matched, and AI summaries of long conversations load only the mail they use.
- After an update, the app comes back with its window if one was open. If the Windows installer
  can't start, the app starts again instead of staying hidden.
- Closing the new-mail popup no longer quits an app that was started in the background, and the
  login item is no longer set to an app on a disk image.

### Security

- A crafted HTML mail could make the app use up the memory. The limits now follow the parser more
  closely, and a hard limit stops the building of the document.
- lettre 0.11.26 (RUSTSEC-2026-0665 to RUSTSEC-2026-0669). The app did not use the affected parts.
- Release builds no longer expose the update signing key to the build of the dependencies.

## [0.1.8] - 2026-12-09

### Added

- The composer's "From" menu now lists the sender addresses of all your accounts, grouped by
  account. Choosing an address of another account moves the draft there: it is sent through that
  account's server, its copy goes to that account's Sent folder, and the draft leaves the old
  account's Drafts folder. The signature follows the chosen address unless you picked one in the
  draft. Read-only accounts appear in "From" but can't be chosen; the menu says where to allow
  changes.

### Fixed

- Menus and dropdowns no longer open out of the window or get cut off. In the toolbar, the inbox
  choice with your accounts, the view menu, "List options", "More actions" and the contacts' export
  menu were hidden under the bar, and picking an entry could slide the top of the window out of
  view. Every menu, suggestion list and small panel now lies above everything else, opens below its
  button (above it only when there is more room there) and always stays completely inside the
  window; a long menu scrolls.
- Composer: in a small window, the panel for your own reminder time and the template list no
  longer run off the right edge, and the recipient suggestions are no longer cut off by the fields
  above the text.
- The menus in the accounts-and-folders sidebar are no longer partly covered by its scroll bar.

### Security

- serde_json 1.0.157 (RUSTSEC-2026-0649, RUSTSEC-2026-0650, RUSTSEC-2026-0659): JSON crafted by a
  server, for example a JMAP server's reply, could exhaust the stack and end the app. serde 1.0.230
  and pin-project-lite 0.2.19 replace versions that were withdrawn.

## [0.1.7] - 2026-12-06

### Added

- HTML signatures: a signature can now be "HTML" as well as "Simple". Paste the HTML of a
  signature (from a signature generator or your company) or import an `.html` file; a live
  preview shows it as it is sent, also as it may look in dark mode. Tables, colours, fonts and
  links (also `tel:`) are kept; scripts, style blocks, forms and anything else not safe in a
  mail are removed, and the editor says what was removed. Pictures embedded as data are kept;
  pictures on the web are fetched once, after you agree, and embedded in the signature, so
  recipients see the logo without loading external content. The composer shows the signature
  as it is sent. Taking over from Thunderbird keeps the layout of HTML signatures.
- A message with a coloured HTML signature asks mail apps to show it on a light background, as
  designed. Your own text stays without colours, as before.

### Fixed

- Windows: no console window flashes up any more when a message with pictures is opened, when an
  attachment preview is shown or when the AI connection is tested.

### Notes

- HTML signatures sync between devices with 0.1.7 or later; a device still on 0.1.6 leaves them
  alone until it is updated.

## [0.1.6] - 2026-12-02

### Changed

- With "Sort the inbox" off, the reading pane no longer shows the "In … · Why here?" hint, in the
  main window and in message windows.
- Clicking anywhere on a card in the new-mail popup opens the message, like "Read"; Delete, Undo
  and Close keep their own action.
- A deleted message (in the trash or in spam) no longer stays in its conversation: it disappears
  from the unfolded conversation and from the reply count, except in the trash or spam folder
  itself. Undo brings it back.

### Added

- The contact panel can be closed with an X at its top right ("Hide contact panel"); the choice
  is remembered like the toolbar button's.

### Fixed

- In All inboxes and in search results, deleting (or any other action on) a message of an
  unfolded conversation that lies in another folder, such as your own draft, did nothing. It now
  works as in that folder, with undo.
- A deleted draft is no longer offered again when the app starts. If it is open in the composer,
  the composer says it was deleted; writing on saves it as a new draft.

## [0.1.5] - 2026-11-28

### Added

- The reading pane warns calmly when a sender is probably not who they claim to be: a brand or
  another address in the name, a contact's name from an unknown address, a look-alike domain
  (paypa1.com, letters from other alphabets), or a failed sender check (DMARC) reported by your
  own mail server. Each warning says what looks odd; nothing is looked up on the network.
- "Trust sender" hides that warning for the address (synced between your devices); Settings →
  Reading lists trusted senders, and "All headers" shows the reasons.
- Swipe a message row with two fingers on a Mac trackpad or a Windows precision touchpad: left
  archives, right marks read or unread. The action shows behind the row and snaps in at a mark;
  let go before it and nothing happens. Choose each direction (archive, delete, read/unread,
  flag, nothing) in Settings → Reading; the choice syncs between devices. Read-only accounts
  explain why nothing happens.

### Changed

- Notifications and newsletters look different from mail from people in the inbox and in All
  inboxes: a bell or newspaper icon before the sender and a quieter style (the sender in grey,
  nothing bold); unread ones keep their dot. Mail from people and from important senders stays as
  strong as before, and bundle rows use the same icon and style. Screen readers name the category.
  Nothing changes when "Sort the inbox" is off.
- Smoother motion: archived, deleted, moved, snoozed and dragged messages slide out and the gap
  closes; conversations, bundles and the sidebar's sections and folders open and close smoothly;
  the new-mail card glides in, out and down to its bar; counters change without a jump. "Reduce
  motion" in the system turns all of it off.
- Snoozing a message in an inbox takes it out of the list at once and moves to the next message.

## [0.1.4] - 2026-11-27

### Changed

- A new look. The app uses the Inter typeface on macOS and Windows (shipped with the app, never
  downloaded), with new light and dark colours. Mail you read or write keeps your system's font.
- One toolbar across the window (the title bar on macOS): the folder's title, unread count and
  list controls over the list, the open message's actions as button groups over the reading
  pane, and search. The quick filter opens from its toolbar button.
- New sidebar: "All accounts" with the unified inbox, Later, Flagged and Sent, and every other
  view, the account groups, saved searches, Activity and the outbox under "More"; favourites with
  icons in their account's colour; one section per account with its inbox, Sent and "More
  folders". Its foot shows when your accounts last synced, or which one is offline, with "Sync
  now" and Settings.
- "All accounts" really covers all accounts: Later, Flagged, Sent and the views under "More" show
  every account's mail in one list, each row handled with its own account.
- Message list: separator lines, the selected message filled in the accent colour while the list
  has the focus, date bands, and a colour stripe per account in lists that mix accounts.
- Reading pane without a card: account and folder above a large subject, the conversation's other
  messages as one-line rows, attachments as cards coloured by file type, and the quick reply as a
  field at the bottom.
- New mail opens as a floating card under the toolbar over the reading pane, while the list stays
  usable. The subject is the card's title, recipients and the sender are chips, the quote is
  folded behind "Show quote", and the card can be minimised to a bar. A compact formatting bar
  with everything else under "More formatting"; "Send" has an arrow with send later and "Send and
  archive"; attach, image, template and "Remind me if no reply" are icons beside it; signature,
  quote, archive the original, read receipt and plain text are under "…".
- The narrow rail is grouped like the sidebar and shows each account's unread count under its
  dot.
- Files dragged from the Finder or the Explorer onto a new mail or the signature editor are read
  from their contents, not their path. Dropping a file anywhere else does nothing.

### Added

- A contact panel on the right, where the window has room, toggled from the toolbar: name,
  address, write mail, all mail, note, recent mail and groups, from your contacts on this
  computer. It steps aside while you write.
- Accounts are reordered as in Thunderbird: a line shows where the account will go, the dragged
  account is dimmed, and Escape cancels; in the sidebar and with the account dots of the narrow
  rail (there also with Alt+Up and Alt+Down).
- "Edit views…" has a line for "More": views above it show under "All accounts", views below it
  under "More".
- The sidebar remembers which sections, accounts, "More" and "More folders" are open, also after a
  restart (on this device).

### Fixed

- Dragging inside the app works on macOS and Windows again: accounts can be reordered and mail can
  be dragged onto folders; holding Option (macOS) or Ctrl (Windows) copies.
- Text and images can be moved by dragging inside the editor.

## [0.1.3] - 2026-11-26

### Added

- Put your accounts in any order: drag an account in the folder column, use Move up/Move down in
  its menu or Alt+Up/Down, or the arrows in Settings → Accounts. The order is the same everywhere
  and syncs.
- Rename an account in the lists: double-click it, press F2 or choose Rename, or use "Name in the
  list" on its settings page. Empty shows the address, and the name never appears in mail you
  send. New accounts show their address until you name them.
- Drag mail from any list (folders, views, All inboxes, search results), also from several
  accounts at once, onto any folder of any account, the favourites or the narrow rail. Dropping
  moves; hold Option (macOS) or Ctrl (Windows) to copy. While dragging, a folder that can't take
  the mail (read-only account) says why; closed folders open and the folder column scrolls at its
  edges.
- Search finds text inside words from three characters on: "uster" finds "Muster", "1234" finds
  an order number inside a word. Put a term in quotes to find whole words only. After the update
  the search index is extended once in the background; until it is done, matches inside words may
  be missing for older mail.
- While you type a search, up to three matching contacts appear on top (name, address or
  domain). Choosing one shows all mail from, to and in copy of that person in every account. New
  filter `contact:` (`kontakt:`).
- Search in Settings finds any option by title or description (Cmd/Ctrl+F in Settings), jumps to
  it and highlights it briefly.
- A learning spam filter (Settings → Inbox, off by default). It learns on your computer from "Mark
  as junk" and "Not junk", and on request from your Junk folders and read inbox mail. New mail
  that looks like spam goes to Junk with Undo, or is only marked as suspected spam where changes
  are off. Mail from yourself, from contacts you wrote to, replies to your mail and senders whose
  images you allow never count as spam. It runs only while the app runs; what it learns stays on
  this device, and only the switch is synced.
- Settings sync: a new device can take over the passwords of its accounts from another device
  ("Take over passwords from another device"). Both devices show the same six-digit code, and only
  accounts with the same servers on both devices are sent. Accounts that sign in with Microsoft or
  Google still sign in on each device.
- Windows 11: the title bar and the side of the main window use Mica, the material of Windows 11
  apps, and follow the app's light or dark theme. Text areas stay solid. Without transparency
  effects or with a contrast theme, the window looks as before.

### Changed

- macOS: Vice Mail now keeps all its passwords and keys in one keychain entry, so after an update
  macOS asks once instead of once per account. The first start of 0.1.3 moves the old entries
  over, and macOS asks one last time for each.
- Message rows start with a narrow column for the unread dot, which becomes the selection box on
  hover; in lists that mix accounts the account's colour dot and name stay visible next to the
  quick actions.
- The narrow sidebar shows each account as a dot in its colour, with its name as tooltip.
- Windows: the unread count on the taskbar button and the notification-area icon uses real,
  smooth digits in the style of Windows' own font, drawn for the exact display scale.
- Windows: after installing or updating, Windows is told to refresh the app icon, so pinned
  taskbar shortcuts show the new blue icon.
- AI reply suggestions are written from the identity's sender name, never from the account's list
  name.

### Removed

- Pictures and initials for senders, contacts and accounts are gone everywhere; contacts keep
  names, notes and spam marks. Stored contact pictures are deleted on update; vCard import skips
  photos and export writes none.

## [0.1.2] - 2026-11-25

### Added

- "Mark folder as read" in every folder's menu (also on a right click): every unread message of
  the folder is marked as read at once and on the server, with "Undo". "Mark all as read" on an
  account does the same for its inbox and its own folders, and on "All inboxes" or an account
  group for the inboxes shown there. Mail that arrives meanwhile stays unread. Works with IMAP and
  JMAP accounts; for accounts that only read, the entry says why it is unavailable.
- A context menu on messages in every list (folders, All inboxes, views such as Later or Flagged,
  search results, the table): right click, the context-menu key or Shift+F10. Reply, Archive, Spam
  and Delete as icons on top, then Open, Reply and forward, read and unread, Mark, Pin, Snooze
  (with its times), Task, Reading list, Remind me if no reply, Move to, Copy to, Tags, Edit as new,
  View source, Save as .eml and Print. It acts on the selection when the row belongs to it, else
  on that row alone, which gets a ring and stays unselected. On a read-only account what would
  change mail on the server shows disabled with the reason and the way to allow changes. Full
  keyboard use with submenus.
- Copy to another folder of the same account (through the outbox, like copies between accounts).
- The quick actions on hover now also show in All inboxes and in search results, acting with each
  message's own account; read-only accounts show them disabled with the reason.
- Vice Mail keeps running when its window is closed: mail keeps arriving, new mail still shows
  the popup and notifications, and the count stays current. The first close explains once how to
  quit. Closing frees the window's web view; Dock, menu-bar icon, notification-area icon, starting
  the app again, a notification or "Read" in the popup open the window again where it was.
  Settings → General can switch this off.
- An icon in the menu bar (macOS, can be hidden) or the notification area (Windows) with the
  number of unread messages and a menu: Open, New Message, Pause Notifications, Quit.
- Pause notifications for an hour or until tomorrow morning, from that menu or Settings →
  Notifications; new mail stays quiet meanwhile and is not announced later.
- "Start with the system" (Settings → General, off by default): the app starts in the background
  at login, without a window.

### Changed

- HTML mail in the dark theme is adapted instead of lying on a white page: the app turns light
  backgrounds dark and dark text light while it prepares the message, keeps hues and images, and
  keeps every readable text readable (contrast stays at least 4.5:1 where it was). Mails with dark
  colours of their own keep them. "Original colours" above a message shows it as the sender
  designed it; Settings → Reading → "Messages in the dark theme" can keep every message on a white
  page. Printing uses the original colours.
- Sent mail carries no text or background colour and says it suits light and dark
  (`color-scheme: light dark`), so it reads well in the recipient's light or dark theme; code
  blocks get a grey line instead of a light grey background.
- Message rows no longer keep an empty column left of the picture: the selection box takes the
  picture's place on hover and while several messages are selected, and the unread dot sits
  narrowly before the picture.
- The logo is blue now, in the GitHub blues of the app's colour scheme (same shapes); app icon,
  Dock and taskbar icons, installer and disk-image icons, wordmark and the artwork in the app.
- Sharper icons and counter on Windows: the number on the taskbar button is drawn for the
  display's scale (16 to 40 px) with pixel-exact digits ("99+" above 99), and the window's
  taskbar icon uses the icon's own drawing of that size. The macOS Dock badge stays current while
  no window is open.
- Spacing pass over every view: the quick filter beside the reading pane is one row (its chips
  show their icons, the names as tooltips) and ends level with the reading pane's toolbar; the AI
  panel's header is as high as the others; icon and label are 8 px apart in buttons, menus, lists
  and the palette (4 px in chips); section labels line up with the rows below them; attachment
  cards are wider so names stay readable; the "n replies" pill never shows a cut-off ellipsis;
  German menu entries keep their "…" on the same line. A test now rejects spacing, size, font and
  radius classes that the design tokens do not define (they produced no CSS, which had left some
  menus, fields and icons without their padding or size).

### Fixed

- The menu of a folder in the sidebar could stick out of the window on the left and leave the
  whole column scrolled sideways with its labels cut off. Menus of the column now fit its width
  and wrap long entries, the column never scrolls sideways, and every menu opens above its button
  or moves back in when there is no room for it.

## [0.1.1] - 2026-11-25

### Added

- New mail at the bottom right of the screen: a small window of the app shows the sender's
  picture or initials, name, subject and two lines of text, with "Read" (opens the message in the
  main window) and "Delete" (into the trash through the outbox, with "Undo"; disabled for
  read-only accounts). Up to three cards, then "N more"; it hides after 10 seconds on screen,
  never while the pointer rests on it, and never takes the focus from the app in front. The same
  rules as before decide what is announced (quiet hours, muted accounts, categories, rules); the
  sound plays as before. Settings → Notifications can switch back to the system's notifications.
- The border between the message list and the reading pane can be dragged, like the sidebar's
  edge: the list's width with the pane on the right, its height with the pane below (keyboard,
  screen reader and double click to reset as there). The size is kept with the window's layout;
  a smaller window keeps the pane readable and the stored size.
- New folders from the app: "New folder…" on an account and "New subfolder…" on a folder (menus
  and command palette) create the folder on the server too. "Reload folders from server" on an
  account shows folders another program created without waiting for the next sync.
- View the source of a message in a window of its own (Cmd/Ctrl+U): the raw message as plain
  text, very large messages cut with "Save as .eml" for the whole. "Show all headers" lists every
  header field under the message head.
- Redirect a message: it goes unchanged to new recipients with `Resent-*` header fields, through
  the outbox with the undo delay. Only for accounts that allow changes.
- Edit as new: a new draft with the recipients, subject, text and attachments of a message, also
  from Sent, without the reply reference.
- Contact groups on the contacts page: create, rename, add and remove members. The composer
  suggests groups and expands them into their members, and suggests Bcc for many recipients.
  Groups travel with the settings sync.
- vCard import and export (`.vcf`, 3.0 and 4.0): single contacts, groups or everything. The
  import merges duplicates; pictures are checked and encoded again in the isolated helper.
- Export a folder as an mbox file, and import an mbox file into a folder through the outbox, with
  progress and cancel.
- Import from Thunderbird: choose a profile, see its accounts, addresses, signatures and local
  folders, and take over what you pick. Passwords are never read; accounts go through the normal
  setup and start read-only.
- Sort a folder, an inbox or the unified inbox by date, sender, recipient (Sent and Drafts),
  subject or size, in either direction, remembered per view; conversations take the place of their
  newest message. The wide list can be shown as a table with sortable, resizable and selectable
  columns. A quick filter bar above the list narrows it to unread, flagged, with attachment, from
  contacts, a tag and text (search language), shows the number of matches and resets with one
  click (Cmd/Ctrl+Shift+K puts the focus into it). "Unread only" moved from the header into it.
- Attachment reminder: when the text you wrote (not the quote or the signature) mentions an
  attachment in English or German and none is there, the app asks before sending or scheduling,
  with "Send anyway" and "Add attachment". Sends from the outbox never ask. Can be turned off under
  Settings → Writing.
- "Remind me if no reply by …": chosen in the composer (tomorrow, in 3 days, next week or a date)
  or later on a sent message. Without a reply in the conversation, in any folder of the account,
  the message comes back above the inbox with "No reply since …"; a reply ends the reminder. A
  "Waiting for reply" view lists all reminders. Local and synced like snoozes.
- "Attachments" view: the attachments of all messages stored on this computer across accounts,
  with filters by kind, sender and account and a file-name search; preview, open, save and "Go to
  message". Attachments not downloaded yet are fetched when opened.
- Tracker protection made visible: tracking pixels, images of known tracking services and images
  with tracking parameters are counted and never loaded, also after "Load images"; the reading pane
  explains what was blocked. Links lose tracking parameters (`utm_*`, `fbclid`, `gclid`, `mc_eid`,
  …) when they are shown and opened; redirects are never resolved. Both can be turned off under
  Settings → Reading.
- Mailbox storage: the used and available space per account (IMAP QUOTA, RFC 9208; JMAP Quota,
  RFC 9425) in the account settings, with a notice from 90 % and a way to find large messages. A
  full mailbox gets a clear message when Drafts or Sent cannot be saved.
- Search filter `larger:` (for example `larger:10M`, German `größer:`; `-larger:` for smaller).

### Changed

- Opening a folder or view with the reading pane on the right or below shows its top message at
  once. It counts as read only once you choose it yourself or work with it; with nothing
  selected, the list keeps its width and the pane says so quietly, instead of a list across the
  window.
- The quick actions of a hovered row no longer cover the "n replies" toggle: they take the place
  of the time at the end of the row, and a click on the toggle unfolds the conversation.
- New colours: the light mode is cool white and light blue-grey with blue, the dark mode uses
  neutral, slightly bluish greys in the manner of GitHub's dark theme instead of warm browns.
  Blue is the new default accent; a theme chosen before stays. Light, dark or system mode can be
  switched from the command palette.

## [0.1.0] - 2026-11-24

The first public release. Internal test builds before it were made for the maintainer only and
were never published. How each part was built and tested is recorded per stage in `docs/stages/`
(German).

### Added

**Accounts and sync**
- IMAP and SMTP accounts with password, TLS or STARTTLS; certificates are checked against the
  system's trust store, TLS through rustls.
- Server settings found from the address on request: DNS SRV records and the domain's own
  autoconfiguration, no third-party directory.
- New accounts are read-only: the app downloads and shows mail but changes nothing on the server
  until the user allows changes for that account.
- Gmail over IMAP with an app password: one message across labels, labels shown and changed,
  archiving as Gmail does it. Known settings and hints for iCloud, Yahoo, GMX, WEB.DE, Fastmail,
  Posteo and others (see `docs/PROVIDERS.md`).
- Fast synchronisation with IDLE, CONDSTORE and QRESYNC where the server offers them; message
  bodies stored compressed on disk and prefetched for offline reading.
- Passwords in the macOS keychain or the Windows Credential Manager only.
- Sign-in with Microsoft (Outlook.com, Microsoft 365) and with Google: OAuth 2.0 with PKCE in the
  system browser and a loopback redirect, refresh tokens in the keychain, XOAUTH2 or OAUTHBEARER
  for IMAP and SMTP, revocation on removal where the provider offers it. Tested against a local
  server; a build needs the project's client IDs (build variables) to offer it.
- JMAP accounts (RFC 8620/8621) with a password or an API token (Bearer), push over EventSource,
  the same outbox and read-only protection as IMAP; tested against Stalwart.
- A guided first start: welcome, account, theme and accent, optional extras, done; skippable and
  shown once.

**Inbox**
- Unified inbox across accounts, single accounts and account groups; accounts can be hidden.
- A virtualised list that stays smooth with 500,000 messages.
- Conversations, on by default and in every inbox view.
- Categories without AI (people, notifications, newsletters) with a priority block, bundled rows
  and per-sender corrections.
- Pins, snooze, tasks, a reading list, a flagged view, favourite folders, folder colours,
  "unread only" and "unread first".
- Creating, renaming and deleting folders through the outbox (deleting asks first).
- Local rules (conditions on sender, recipient, subject, list or account; actions such as move,
  mark read, category, pin), running while the app runs.
- Blocking senders; moving and copying messages between accounts.

**Reading**
- HTML mail sanitised in Rust and shown in a sandboxed frame without scripts and with a strict
  Content Security Policy; plain text as fallback.
- Remote images and tracking pixels blocked until allowed once or always for a sender; allowed
  images are fetched by the core without cookies or referrer, and never from private network
  addresses.
- Every link shows its real target before it opens in the system browser, with a warning when
  text and target differ or the domain looks deceptive.
- Attachments: save, save all, open with the system after a check; previews of images, PDF pages
  and text rendered by the core in a separate helper process with time and memory limits; pinned
  attachments. Files written from attachments carry the system's quarantine or zone mark.
- Every image in a mail is decoded and re-encoded in that helper before it is shown, so no bytes
  from a sender reach the system's image decoders. Text-direction control characters are removed
  from subjects and sender names.
- Calendar invitations shown readably and handed to the system calendar.
- One-click unsubscribe (RFC 8058) on request.
- Print, save as PDF, export as `.eml`, open `.eml` files; messages in their own window; find in
  message.
- Read receipts only by the standard (RFC 8098): requested per message, never answered without
  asking.

**Actions**
- Read and unread, flag, archive, delete, move, spam, keywords, multiple selection and undo.
- Every change goes through an outbox that survives crashes and restarts, never applies an action
  twice, and shows its state; conflicts and server errors are shown, not hidden.

**Writing**
- Rich text and plain text, sent as `multipart/alternative` with mail-safe HTML; pasted HTML from
  Word or web pages is cleaned.
- Several identities, signatures per identity, templates (optionally with recipients), inline
  images, attachments by picker or drag and drop.
- Drafts saved locally and in the server's Drafts folder; drafts written by other programs keep
  their inline images, and an original that cannot be carried over is left untouched.
- Undo send, send later (while the app runs), "send and archive", inline quick reply, composer in
  its own window.
- Contacts collected from sent and received mail, ranked by use; names editable, duplicates merged.

**Search**
- Offline full-text search over all stored mail, first results while typing.
- Operators: `from:` `to:` `cc:` `subject:` `in:` `account:` `filename:` `has:attachment`
  `is:unread` `is:flagged` `is:snoozed` `before:` `after:` `older_than:` `newer_than:`, phrases and
  `-` to exclude.
- Saved and recent searches; continuing a search on the server.

**Settings sync**
- Accounts (without passwords), identities, signatures, templates, rules, saved searches, settings
  and more merged between devices through a hidden folder in a mailbox of the user's choice.
- Encrypted with age; the key is protected by a passphrase. The mail server sees only the number,
  size and timing of entries. Format in `docs/SYNC.md`. The folder can be in an IMAP or a JMAP
  account.
- A server change for an account that arrives from another device waits for the user's
  confirmation; the stored password is never sent to a server named only by a synced record.

**AI (optional, off by default)**
- Local MCP server: AI clients such as Claude Desktop, Claude Code, Cursor or LM Studio can search
  and read the accounts the user shares, and create drafts where allowed. No tool can send, delete,
  move or mark mail. Local connections only (Unix socket or named pipe), every client can be
  revoked, every access is listed.
- AI in the app with a provider the user chooses: any OpenAI-compatible server (Ollama, LM Studio,
  llama.cpp, OpenRouter, OpenAI) or the Anthropic API. Thread summaries, reply suggestions,
  writing help, questions about mail answered from local search results with sources, hints about
  unanswered mail.
- Before anything is sent to a cloud provider the app asks and shows the size of the transfer;
  cloud use is allowed per account. Mail content is treated as data, never as instructions; the
  built-in model has no tools.

**Interface**
- Three layouts (reading pane right, below, or list only), compact and comfortable density, an
  accounts and folders column.
- Full keyboard control with changeable shortcuts and conflict detection, a command palette
  (Cmd+K / Ctrl+K).
- Screen-reader roles and labels, visible focus, contrast checked in light and dark mode, text size
  80 to 150 %, respects "reduce motion".
- Light and dark mode following the system, six accent colours (orange by default).
- Native notifications per account with quiet hours, notification sounds, an unread badge on the
  dock or taskbar icon.
- Default mail app for `mailto:` links.
- "Export diagnostics…" (Settings → About): a readable text file with versions, system details,
  counts and recent logs, without addresses, content, host names of the user's servers or
  secrets.
- English and German.

**Installation and updates**
- macOS disk image for Apple silicon and a Windows installer (x64), with SHA-256 checksums.
- In-app updates from the GitHub releases, verified against the project's update key and the
  announced version. Checking only when the user turns it on (asked once, off by default) or
  clicks "Check now"; downloading and installing only on click.
- Database backups before every migration; a database newer than the app is refused with a clear
  message, and a database that cannot be opened shows a notice with the way back to a backup.

**Security**
- A threat model (`docs/SECURITY_MODEL.md`) with the findings of the review before the first
  release, what was fixed and what stays open and why, and a fuzzing campaign over the MIME,
  HTML, image and PDF paths.

### Known gaps

- The Windows build has not been tested on a Windows PC yet.
- The Windows installer is not code-signed. macOS signing and notarisation are prepared and start
  once the Apple developer membership is active; until then macOS builds are only ad-hoc signed.
- Sign-in with Microsoft and Google has not been tried with real accounts; it needs the project's
  app registrations first. Fastmail over JMAP is untested.
- Spell checking uses the system's and has not been checked on either platform.
- Questions about mail in natural language are built and tested with a stand-in model only, not
  yet with a real one.
- Not planned for version 1: PGP and S/MIME, calendar and contact sync, POP3, encryption of the
  local database (use FileVault or BitLocker).

[Unreleased]: https://github.com/othervice/vice-mail/compare/v0.1.9...HEAD
[0.1.9]: https://github.com/othervice/vice-mail/compare/v0.1.8...v0.1.9
[0.1.8]: https://github.com/othervice/vice-mail/compare/v0.1.7...v0.1.8
[0.1.7]: https://github.com/othervice/vice-mail/compare/v0.1.6...v0.1.7
[0.1.6]: https://github.com/othervice/vice-mail/compare/v0.1.5...v0.1.6
[0.1.5]: https://github.com/othervice/vice-mail/compare/v0.1.4...v0.1.5
[0.1.4]: https://github.com/othervice/vice-mail/compare/v0.1.3...v0.1.4
[0.1.3]: https://github.com/othervice/vice-mail/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/othervice/vice-mail/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/othervice/vice-mail/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/othervice/vice-mail/releases/tag/v0.1.0
