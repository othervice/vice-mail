import { screen, within } from "@testing-library/react";
import axe from "axe-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { visibleBounds } from "../src/components/floating";
import { makeAccount, mockCore, standardMailboxes } from "./support/core";
import { renderApp } from "./support/render";

/*
 * Stage 21, item 3 (decision 0063): the menus of the accounts-and-folders column are as wide as the
 * column's rows, never wider, with names that wrap instead of being cut off; the column never
 * scrolls sideways. Stage 29 (decision 0098): every menu lies over everything and stays inside
 * the window (floating.test.tsx has the placement itself).
 */

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
});

const ADA = makeAccount({ writesEnabled: true, displayName: "Ada" });

function setup(account = ADA) {
  mockCore({ accounts: [account], mailboxes: standardMailboxes(account.id), messages: { 1: [], 5: [], 6: [] } });
  return renderApp();
}

type User = ReturnType<typeof renderApp>["user"];

async function openColumn(user: User) {
  if (screen.queryByTestId("sidebar-column")) return;
  await user.click(await screen.findByRole("button", { name: "Folders" }));
  await screen.findByTestId("sidebar-column");
}

describe("menus of the column", () => {
  it("are as wide as the column allows, with names that wrap instead of being cut off", async () => {
    const { user } = setup();
    await openColumn(user);
    await user.click(await screen.findByRole("button", { name: "Options for Projekte" }));
    const menu = await screen.findByRole("menu", { name: "Options for Projekte" });
    expect(menu.className).toContain("w-[min(var(--ui-sidebar-menu-width),calc(var(--ui-sidebar-width)-var(--ui-space-4)))]");
    expect(menu.className).not.toContain("min-w-");
    for (const item of within(menu).getAllByRole("menuitem")) {
      expect(item.className).toContain("min-h-8");
      expect(item.querySelector(".truncate")).toBeNull();
    }
    // The column's content clips sideways, and its scrolling area goes back if moved sideways.
    const scroll = screen.getByTestId("sidebar-scroll");
    expect(scroll.firstElementChild?.className).toContain("overflow-x-clip");
    scroll.scrollLeft = 40;
    scroll.dispatchEvent(new Event("scroll"));
    expect(scroll.scrollLeft).toBe(0);
  });

  it("have no serious accessibility findings, with an unavailable entry and its reason", async () => {
    const reader = makeAccount({ writesEnabled: false, displayName: "Leser" });
    const { user } = setup(reader);
    await openColumn(user);
    await user.click(await screen.findByRole("button", { name: "Options for Projekte" }));
    await screen.findByRole("menu", { name: "Options for Projekte" });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const results = await axe.run(document.body, { resultTypes: ["violations"], iframes: false, rules: { "color-contrast": { enabled: false } } });
    const serious = results.violations
      .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
      .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`);
    expect(serious).toEqual([]);
  });
});

describe("menu placement", () => {
  it("lies over everything, as wide as the column's rows, and takes the column's width along", async () => {
    const { user } = setup();
    await openColumn(user);
    const column = screen.getByTestId("sidebar-column");
    column.style.setProperty("--ui-sidebar-width", "13rem");
    await user.click(await screen.findByRole("button", { name: "Options for Projekte" }));
    const menu = await screen.findByRole("menu", { name: "Options for Projekte" });
    // Stage 29 (decision 0098): in the body, not in the column that clips and scrolls.
    expect(menu.parentElement).toBe(document.body);
    expect(column.contains(menu)).toBe(false);
    expect(menu.style.getPropertyValue("--ui-sidebar-width")).toBe("13rem");
    expect(menu.className).toContain("fixed");
  });

  it("knows what can be seen: the window cut down by clipping ancestors", () => {
    const outer = document.createElement("div");
    outer.style.setProperty("overflow-y", "auto");
    const inner = document.createElement("div");
    outer.append(inner);
    document.body.append(outer);
    vi.spyOn(outer, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 50, 300, 400));
    expect(visibleBounds(inner)).toEqual({ left: 0, top: 50, right: window.innerWidth, bottom: 450 });
    outer.remove();
  });
});
