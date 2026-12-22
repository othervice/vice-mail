import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { completeAddress } from "../src/features/composer/addresses";
import { useComposerStore } from "../src/stores/composer";
import { makeAccount, mockCore, standardMailboxes } from "./support/core";
import { renderApp } from "./support/render";

// Stage 31 (review, finding 1): Enter and Tab never put a suggestion for an earlier text into a
// recipient field, and a whole address typed out wins over a suggestion.

const ADA = makeAccount({ writesEnabled: true });
const ANNA = { name: "Anna Muster", email: "anna@example.org", sent: 4 };

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  useComposerStore.setState({ session: null, openDraftId: null, sends: [], problems: [] });
});

async function setup() {
  mockCore({ accounts: [ADA], mailboxes: standardMailboxes(), messages: { 1: [] }, compose: { contacts: [ANNA] } });
  const { user } = renderApp();
  await user.click(await screen.findByRole("button", { name: "New message" }));
  const field = await screen.findByRole("combobox", { name: "To" });
  const chips = () => within(screen.getByTestId("composer-to")).queryAllByTestId("recipient-chip").map((chip) => chip.getAttribute("title"));
  return { user, field, chips };
}

describe("recipient suggestions", () => {
  it.each(["Enter", "Tab"])("%s right after more typing takes what stands in the field, not the old suggestion", async (key) => {
    const { user, field, chips } = await setup();
    await user.type(field, "an");
    await screen.findByRole("option", { name: /Anna Muster/ });
    // Within the pause before the suggestions follow.
    fireEvent.change(field, { target: { value: "andreas@new.ch" } });
    await user.keyboard(`{${key}}`);
    expect(chips()).toEqual(["andreas@new.ch"]);
  });

  it("a whole address typed out wins over a suggestion, unless one is chosen with the arrow keys", async () => {
    const { user, field, chips } = await setup();
    // Whole as it stands, and also the start of Anna's address.
    await user.type(field, "anna@example.or");
    const option = await screen.findByRole("option", { name: /Anna Muster/ });
    expect(option.getAttribute("aria-selected")).toBe("false");
    expect(field.getAttribute("aria-activedescendant")).toBeNull();
    await user.keyboard("{Enter}");
    expect(chips()).toEqual(["anna@example.or"]);

    await user.type(field, "anna@example.or");
    await screen.findByRole("option", { name: /Anna Muster/ });
    await user.keyboard("{ArrowDown}{Enter}");
    expect(chips()).toEqual(["anna@example.or", "Anna Muster <anna@example.org>"]);
  });

  it("knows a whole address from the start of one", () => {
    expect(completeAddress("andreas@new.ch")?.email).toBe("andreas@new.ch");
    expect(completeAddress("Andreas <andreas@new.ch>")).toEqual({ name: "Andreas", email: "andreas@new.ch" });
    for (const text of ["", "an", "anna@", "anna@example", "anna@example.", "anna@example.o", "a@b.ch, c@d.ch"]) expect(completeAddress(text)).toBeNull();
  });
});

describe("a whole address and its suggestions", () => {
  it("highlights nothing for another address, the contact itself for its own", async () => {
    const { user, field, chips } = await setup();
    await user.type(field, "anna@example.org");
    const own = await screen.findByRole("option", { name: /Anna Muster/ });
    expect(own.getAttribute("aria-selected")).toBe("true");
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(chips()).toEqual(["Anna Muster <anna@example.org>"]);
    });
  });
});
