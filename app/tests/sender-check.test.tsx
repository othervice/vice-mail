/**
 * Stage 24 (decision 0092): the warning that a sender may not be genuine. One line per reason the
 * core found, an accessible note (not only colour), "Trust sender" with undo, the list under
 * Settings → Reading, and nothing for ordinary or trusted senders.
 */
import { act, screen, waitFor, within } from "@testing-library/react";
import axe from "axe-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MessageListItem, SenderCheck } from "../src/services/ipc";
import { useUiStore } from "../src/stores/ui";
import {
  htmlBody,
  makeAccount,
  makeMessage,
  makeView,
  mockCore,
  standardMailboxes,
} from "./support/core";
import { emitCore } from "./support/events";
import { renderApp } from "./support/render";

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

const ADA = makeAccount({ writesEnabled: true });

async function seriousFindings(): Promise<string[]> {
  const results = await axe.run(document.body, {
    resultTypes: ["violations"],
    iframes: false,
    rules: { "color-contrast": { enabled: false } },
  });
  return results.violations
    .filter(
      (violation) =>
        violation.impact === "serious" || violation.impact === "critical",
    )
    .map(
      (violation) =>
        `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`,
    );
}

const SPOOFED: SenderCheck = {
  address: "service@paypa1.com",
  trusted: false,
  reasons: [
    { kind: "nameClaimsBrand", brand: "PayPal", domain: "paypa1.com" },
    {
      kind: "lookalike",
      domain: "paypa1.com",
      ascii: null,
      imitates: "paypal.com",
      how: "letters",
    },
  ],
};

function setup(
  check: SenderCheck | null,
  extra: Parameters<typeof mockCore>[0] = {},
  language: "en" | "de" = "en",
) {
  const message: MessageListItem = makeMessage({
    subject: "Ihr Konto",
    from: { name: "PayPal", email: "service@paypa1.com" },
  });
  const core = mockCore({
    accounts: [ADA],
    mailboxes: standardMailboxes(),
    messages: { 1: [message] },
    views: {
      [message.id]: makeView(message, {
        body: htmlBody("<p>Bitte bestätigen</p>"),
        senderCheck: check,
      }),
    },
    readingPreferences: { markReadOnOpen: "never" },
    preferences: { theme: "light", language },
    ...extra,
  });
  return { core, message, ...renderApp(language) };
}

async function openFirst(user: ReturnType<typeof renderApp>["user"]) {
  const [row] = await screen.findAllByRole("option");
  if (!row) throw new Error("no row");
  await user.click(row);
  await screen.findByTestId("message-card");
}

describe("stage 24, sender authenticity", () => {
  it("warns with one concrete line per reason, as an accessible note", async () => {
    const { user } = setup(SPOOFED);
    await openFirst(user);
    const warning = await screen.findByRole("note", {
      name: "Caution: the sender may not be genuine",
    });
    expect(warning.dataset["testid"]).toBe("sender-warning");
    const lines = within(warning)
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(lines).toEqual([
      "The name says “PayPal”, but the address is from paypa1.com.",
      "paypa1.com looks like paypal.com.",
    ]);
    expect(
      within(warning).getByRole("button", {
        name: "Trust service@paypa1.com and stop warning about it",
      }),
    ).toBeTruthy();
    // Above the body, below the sender's line.
    const card = screen.getByTestId("message-card");
    const frame = within(card).getByTestId("mail-frame");
    expect(
      warning.compareDocumentPosition(frame) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(await seriousFindings()).toEqual([]);
  });

  it("says every kind of reason in German, with the informal du", async () => {
    const { user } = setup(
      {
        address: "chef@gmail.com",
        trusted: false,
        reasons: [
          { kind: "ownAddressUnconfirmed", address: "ada@example.org" },
          { kind: "authFailed", domain: "paypal.com" },
          {
            kind: "nameHasAddress",
            named: "service@paypal.com",
            domain: "evil.example",
          },
          { kind: "nameClaimsBrand", brand: "PayPal", domain: "gmail.com" },
          {
            kind: "nameOfContact",
            name: "Klaus Mustermann",
            known: "klaus@firma.example",
          },
          {
            kind: "lookalike",
            domain: "аррӏе.com",
            ascii: "xn--80ak6aa92e.com",
            imitates: "apple.com",
            how: "script",
          },
          {
            kind: "lookalike",
            domain: "paypal-secure.com",
            ascii: null,
            imitates: "paypal.com",
            how: "addedWord",
          },
          {
            kind: "domainInSubdomain",
            domain: "paypal.com.login.example",
            named: "paypal.com",
            actual: "login.example",
          },
          {
            kind: "foreignLetters",
            domain: "shоp.example",
            ascii: "xn--shp-ted.example",
          },
          { kind: "authUnconfirmed", domain: "firma.example" },
        ],
      },
      {},
      "de",
    );
    await openFirst(user);
    const warning = await screen.findByRole("note", {
      name: "Vorsicht: Der Absender ist vielleicht nicht echt",
    });
    const lines = within(warning)
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(lines).toEqual([
      "Die Mail trägt deine eigene Adresse als Absender, aber dein Mailserver konnte nicht bestätigen, dass sie von dir kommt.",
      "Die Absenderprüfung (DMARC) deines Mailservers ist für paypal.com fehlgeschlagen.",
      "Der Name enthält die Adresse service@paypal.com, die Mail kommt aber von evil.example.",
      "Der Name sagt „PayPal“, die Adresse ist von gmail.com.",
      "Du schreibst „Klaus Mustermann“ an klaus@firma.example; diese Mail kommt von einer anderen Adresse.",
      "аррӏе.com sieht aus wie apple.com, ist aber mit anderen Schriftzeichen geschrieben (xn--80ak6aa92e.com).",
      "paypal-secure.com sieht aus wie paypal.com, gehört aber nicht dazu.",
      "paypal.com.login.example gehört nicht zu paypal.com, sondern zu login.example.",
      "shоp.example (xn--shp-ted.example) ist mit Buchstaben anderer Alphabete geschrieben, die wie lateinische aussehen.",
      "Dein Mailserver konnte nicht bestätigen, dass die Mail wirklich von firma.example kommt.",
    ]);
    expect(
      within(warning).getByRole("button", {
        name: "chef@gmail.com vertrauen und nicht mehr warnen",
      }).textContent,
    ).toBe("Absender vertrauen");
  });

  it("trusting hides the warning, says so with undo, and undo brings it back", async () => {
    const { core, user } = setup(SPOOFED);
    await openFirst(user);
    const warning = await screen.findByTestId("sender-warning");
    await user.click(
      within(warning).getByRole("button", {
        name: /^Trust service@paypa1.com/,
      }),
    );
    const done = await screen.findByTestId("sender-trusted");
    expect(done.getAttribute("role")).toBe("status");
    expect(done.textContent).toContain(
      "You trust service@paypa1.com. No more warnings for this address.",
    );
    expect(screen.queryByTestId("sender-warning")).toBeNull();
    expect(core.callsOf("trust_sender")).toEqual([
      { address: "service@paypa1.com" },
    ]);
    expect(core.trustedSenders()).toEqual(["service@paypa1.com"]);

    await user.click(within(done).getByRole("button", { name: "Undo" }));
    await screen.findByTestId("sender-warning");
    expect(core.trustedSenders()).toEqual([]);
    expect(screen.queryByTestId("sender-trusted")).toBeNull();
    expect(await seriousFindings()).toEqual([]);
  });

  it("shows nothing for an ordinary sender, a trusted one or the user's own mail", async () => {
    const cases: [
      SenderCheck | null,
      { address: string; createdAt: number }[],
    ][] = [
      [null, []],
      [{ address: "anna@example.org", trusted: false, reasons: [] }, []],
      [
        { ...SPOOFED, trusted: true },
        [{ address: SPOOFED.address, createdAt: 1 }],
      ],
    ];
    for (const [check, trustedSenders] of cases) {
      const { core, user, unmount } = setup(check, { trustedSenders });
      await openFirst(user);
      await screen.findByTestId("mail-frame");
      // The list is asked for only where a warning could show.
      await waitFor(() => {
        expect(core.callsOf("list_trusted_senders").length).toBe(check?.reasons.length ? 1 : 0);
      });
      expect(screen.queryByTestId("sender-warning")).toBeNull();
      expect(screen.queryByTestId("sender-trusted")).toBeNull();
      unmount();
    }
  });

  it("follows the trusted list of other windows and devices", async () => {
    const { core, user } = setup(SPOOFED, {
      trustedSenders: [{ address: "service@paypa1.com", createdAt: 1 }],
    });
    await openFirst(user);
    await screen.findByTestId("mail-frame");
    await waitFor(() => {
      expect(core.callsOf("list_trusted_senders").length).toBeGreaterThan(0);
    });
    expect(screen.queryByTestId("sender-warning")).toBeNull();
    // Taken back on another device: the list changes, the warning returns.
    core.setTrustedSenders([]);
    await emitCore({ type: "contactsChanged" });
    await screen.findByTestId("sender-warning");
  });

  it("names the reasons in “All headers”, also for a trusted sender", async () => {
    const { user } = setup({ ...SPOOFED, trusted: true }, { trustedSenders: [{ address: SPOOFED.address, createdAt: 1 }] });
    await openFirst(user);
    await user.click(screen.getByRole("button", { name: "More for this message" }));
    await user.click(await screen.findByRole("menuitem", { name: "Show all headers" }));
    const block = await screen.findByTestId("all-headers-sender");
    expect(block.textContent).toContain("Is the sender genuine?");
    expect(block.textContent).toContain("paypa1.com looks like paypal.com.");
    expect(block.textContent).toContain("You trust this sender, so the message shows no warning.");
    expect(screen.queryByTestId("sender-warning")).toBeNull();
    expect(await seriousFindings()).toEqual([]);
  });

  it("lists trusted senders under Settings → Reading, where trust can be taken back", async () => {
    const { core, user } = setup(null, {
      trustedSenders: [
        { address: "service@paypa1.com", createdAt: 1 },
        { address: "chef@gmail.com", createdAt: 2 },
      ],
    });
    act(() => {
      useUiStore.getState().showSettings("reading");
    });
    const list = await screen.findByRole("list", { name: "Trusted senders" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "chef@gmail.comStop trusting",
      "service@paypa1.comStop trusting",
    ]);
    await user.click(
      within(list).getByRole("button", {
        name: "Stop trusting chef@gmail.com",
      }),
    );
    await waitFor(() => {
      expect(core.trustedSenders()).toEqual(["service@paypa1.com"]);
    });
    await user.click(
      screen.getByRole("button", { name: "Stop trusting service@paypa1.com" }),
    );
    expect(await screen.findByTestId("trusted-senders-empty")).toBeTruthy();
    expect(await seriousFindings()).toEqual([]);
  });
});
