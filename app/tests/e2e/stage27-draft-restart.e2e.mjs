// Stage 27, item 3 (decision 0095), after a restart: stage27-draft.e2e.mjs left two drafts of
// alice behind, one deleted as a message (its copy went to the trash while the composer had it
// open) and one still being written. The start offers only the one still being written; the
// deleted one is gone from the drafts (its row was dropped once its delete was final). Then the
// accounts go and the conversation view is put back as it was.
import assert from "node:assert/strict";
import { browser } from "@wdio/globals";
import { attach, coreCall, readState, setConversations, testId } from "./support/app.mjs";

describe("stage 27: a deleted draft is not offered after a restart", () => {
  let state = null;

  before(async () => {
    state = readState()?.s27 ?? null;
    assert.ok(state, "stage27-draft.e2e.mjs ran before this spec");
    await attach();
  });

  after(async () => {
    const left = await coreCall("list_accounts").catch(() => []);
    for (const a of left) await coreCall("remove_account", { accountId: a.id }).catch((e) => console.log(`cleanup failed: ${e}`));
    if (state) await setConversations(state.conversationsBefore).catch(() => undefined);
  });

  it("offers the draft still being written, never the deleted one", async () => {
    const offer = testId("draft-restore");
    await offer.waitForExist({ timeout: 20000 });
    const text = await offer.getText();
    console.log(`\nE2E REPORT ${JSON.stringify({ restoreOffer: text })}\n`);
    assert.match(text, /1 unsent draft is waiting\./);
    assert.ok(text.includes(state.live), `the live draft is offered: ${text}`);
    assert.ok(!text.includes(state.deleted), `the deleted draft is offered: ${text}`);
    const drafts = await coreCall("list_drafts", { accountId: null });
    assert.deepEqual(
      drafts.map((d) => d.subject),
      [state.live],
    );
    await testId("draft-restore-dismiss").click();
    await browser.waitUntil(async () => !(await testId("draft-restore").isExisting()), { timeout: 5000, timeoutMsg: "the offer stayed" });
  });
});
