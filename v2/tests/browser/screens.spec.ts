import { type Locator, expect } from "@playwright/test";
import type { GameEvent, Tile } from "../../src/game/game";
import type { Screen, SeatInfo } from "../../src/server/messages";
import { hideTips, names, open, player, test, view } from "./pretend";

// Situations that are hard to reach by playing (§8).

const played: GameEvent = { type: "played", seat: 2, tile: [1, 2], line: 0 };
const caught: GameEvent = { type: "calledOut", seat: 0, by: 1, right: true, drew: 2 };

test("when you're caught, the two tiles you drew are raised until your next turn", async ({ page, home }) => {
  const players = names.slice(0, 3).map((name) => player(name));
  const { send } = await open(page, home, view(players, [[5, 2]]));
  await expect(page.locator(".hand button")).toHaveCount(1);
  send(view(players, [[8, 1], [5, 2], [4, 0]], { events: [caught] }));
  await expect(page.locator(".hand .raised")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "8-1, the tile you drew" })).toBeVisible();
  await expect(page.getByRole("button", { name: "5-2", exact: true })).not.toHaveClass(/raised/);
  // Neither time nor someone else's turn changes that.
  send(view(players, [[8, 1], [5, 2], [4, 0]], { events: [caught, played], turn: 2 }));
  await page.waitForTimeout(5_500);
  await expect(page.locator(".hand .raised")).toHaveCount(2);
  send(view(players, [[8, 1], [5, 2], [4, 0]], { events: [caught, played], turn: 0 }));
  await expect(page.locator(".hand .raised")).toHaveCount(0);
});

test("your line is at the bottom, and the others are above it in turn order", async ({ page, home }) => {
  const players = names.slice(0, 4).map((name) => player(name));
  await open(page, home, view(players, [[5, 2]], { seat: 2 }));
  await expect(page.locator(".who strong")).toHaveText(["Joe", "Ari", "Reece", "Callie"]);
});

test("while it's reconnecting, the table can't be tapped", async ({ page, home }) => {
  const players = names.slice(0, 3).map((name) => player(name, { canCallOut: name === "Reece" }));
  const { sent, drop } = await open(page, home, view(players, [[5, 2]]));
  await expect(page.getByText("Call out")).toBeVisible();
  await page.routeWebSocket(/api\/games/, () => {});
  drop();
  await expect(page.getByText("Reconnecting")).toBeVisible();
  const { x, y } = (await page.getByText("Call out").boundingBox())!;
  await page.mouse.click(x + 5, y + 5);
  expect(await page.locator("main").evaluate((e) => getComputedStyle(e).pointerEvents)).toBe("none");
  expect(sent.some((data) => data.includes("callOut"))).toBe(false);
});

test("scores are listed lowest first", async ({ page, home }) => {
  const players = [player("Ari", { total: 30 }), player("Reece", { total: 12 }), player("Joe", { total: 21 })];
  const over = { turn: null, result: { winners: [1], points: [5, 0, 7] }, nextDouble: 8 };
  await open(page, home, view(players, [[5, 0]], over));
  await page.getByText("See scores").click();
  await expect(page.locator(".totals tbody th")).toHaveText(["Reece", "Joe", "Ari"]);
  await expect(page.locator(".totals .total")).toHaveText(["12", "21", "30"]);
});

test("if the host removes you, you go home, and the link still works", async ({ page, home }) => {
  const seats: SeatInfo[] = [
    { name: "Ari", avatar: "can", host: true, computer: false, personality: null, offline: false },
  ];
  const { send, sent } = await open(page, home, { type: "waitingRoom", seat: 0, seats, length: "quick" });
  await expect(page.getByText("Start game")).toBeVisible();
  send({ type: "removed" });
  await expect(page.getByText("Create a game")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
  await page.goBack();
  const hello = '{"type":"hello","key":null}';
  await expect.poll(() => sent).toEqual([hello, hello]);
});

test("the host picks each computer's personality, and everyone sees it", async ({ page, home }) => {
  const person = { host: false, computer: false, personality: null, offline: false };
  const seats: SeatInfo[] = [
    { ...person, name: "Ari", avatar: "can", host: true },
    { ...person, name: "Reece", avatar: "crab" },
    { ...person, name: "Computer 1", avatar: "train", computer: true, personality: "kind" },
  ];
  await page.setViewportSize({ width: 320, height: 568 });
  const room = { type: "waitingRoom", seats, length: "quick" } as const;
  const { send, sent } = await open(page, home, { ...room, seat: 0 });
  const menu = page.getByLabel("Computer 1’s personality");
  await expect(menu).toHaveValue("kind");
  await menu.selectOption("Sneaky");
  const change = { type: "setPersonality", seat: "Computer 1", personality: "sneaky" };
  await expect.poll(() => sent.at(-1)).toBe(JSON.stringify(change));
  // The whole name fits, even here.
  const name = page.getByText("Computer 1", { exact: true });
  expect(await name.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  send({ ...room, seat: 1 });
  await expect(menu).toHaveCount(0);
  await expect(page.locator(".row").last()).toContainText("Kind");

  const players = [player("Ari"), player("Reece", { computer: true, personality: "forgetful" })];
  send(view(players, [[5, 2]]));
  await expect(page.getByRole("region", { name: "Reece’s line" })).toContainText("Forgetful");
});

test("computers' names fit everywhere, with their personalities", async ({ page, home }) => {
  await page.addInitScript(() => localStorage.setItem("tips", '["arrange"]'));
  const forgetful = { computer: true, personality: "forgetful" } as const;
  const players = names.map((_, i) => ({
    ...player(names[i], i ? forgetful : {}),
    name: i ? `Computer ${i}` : "Ari",
    total: 100 + i,
  }));
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  await page.setViewportSize({ width: 320, height: 568 });
  const seats = players.map(({ name, avatar, host, offline, computer, personality }) => ({
    name, avatar, host, offline, computer, personality,
  })); // prettier-ignore
  const door: Screen = { type: "join", started: true, seats, waitingAs: null };
  const { send } = await open(page, home, door);
  const name = page.getByText("Computer 7", { exact: true });
  await expect(name).toBeVisible();
  expect(await name.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  expect(await fits()).toBe(true);

  const points = players.map(() => 99);
  send(view(players, [[5, 2]], { turn: null, result: { winners: [0], points }, nextDouble: 8 }));
  await page.getByText("See scores").click();
  await expect(page.locator(".totals")).toContainText("Forgetful");
  expect(await fits()).toBe(true);
  const table = (await page.locator(".totals").boundingBox())!;
  expect(table.x + table.width).toBeLessThanOrEqual(320);

  await page.setViewportSize({ width: 1280, height: 800 });
  send(view(players, [[5, 2]], { round: 2 }));
  await expect(page.locator(".line")).toHaveCount(8);
  expect(await page.locator("main").evaluate((e) => e.scrollHeight - e.clientHeight)).toBe(0);
});

const longLine: Tile[] = [
  [9, 8], [8, 8], [8, 3], [3, 6], [6, 5], [5, 5], [5, 7], [7, 2], [2, 2], [2, 0], [0, 4], [4, 4],
  [4, 1], [1, 6], [6, 6], [6, 2], [2, 5],
]; // prettier-ignore

for (const count of [2, 4, 5, 6, 8]) {
  test(`nothing runs off the side of a phone with ${count} players`, async ({ page, home }) => {
    const crowded = { tiles: 1, line: longLine, canCallOut: true };
    const players = names.slice(0, count).map((name) => player(name, crowded));
    players[0] = player("Ari", { line: longLine });
    const dropped = { canCallOut: false, penny: true, offline: true, canCover: true };
    players[1] = player("Reece", { ...crowded, ...dropped });
    const talking = names.slice(1, count).map((_, i): GameEvent => ({
      type: "playedElsewhere", seat: i + 1, couldPlayOwn: true,
    }));
    const { send } = await open(page, home, view(players, [[5, 2]]));
    for (const width of [320, 360, 375, 390, 412]) {
      await page.setViewportSize({ width, height: 664 });
      send(view(players, [[5, 2]], { events: [played, ...talking] }));
      await expect(page.getByText("Could play on my own")).toHaveCount(count - 1);
      await expect(page.getByText("Call out")).toHaveCount(count - 2);
      const checkFits = async () => {
        const right = await page
          .locator("main *")
          .evaluateAll((all) => Math.max(...all.map((e) => e.getBoundingClientRect().right)));
        expect(right, `${width} wide`).toBeLessThanOrEqual(width);
      };
      await checkFits();
      // Opening a line shows every tile.
      await page.getByRole("button", { name: /^Show \d+ more/ }).last().click();
      await expect(page.locator(".line").last().locator(".tiles > .domino")).toHaveCount(
        longLine.length + 1,
      );
      await checkFits();
      await page.getByRole("button", { name: "Show fewer tiles" }).click();
    }
  });
}

/** The short side of a tile. */
const width = (tile: Locator) =>
  tile.evaluate((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height));

// A folding phone, folded and open, and a laptop.
for (const [screen, size, hand, least] of [
  ["a phone", { width: 411, height: 850 }, 35, 28],
  ["a small tablet", { width: 750, height: 688 }, 44, 19],
  ["a laptop", { width: 1280, height: 800 }, 52, 24],
] as const) {
  test(`on ${screen}, 8 lines fit, and your tiles aren't much bigger than theirs`, async ({ page, home }) => {
    await page.setViewportSize(size);
    await hideTips(page);
    const players = names.map((name) => player(name));
    await open(page, home, view(players, longLine.slice(0, 9)));
    const main = page.locator("main");
    const hidden = () => main.evaluate((e) => e.scrollHeight - e.clientHeight);
    expect(await hidden()).toBeLessThanOrEqual(0);
    // They still fit when the reactions are open, or closed.
    await page.locator(".smiley").click();
    expect(await hidden()).toBeLessThanOrEqual(0);
    await page.locator(".smiley").click();
    expect(await width(page.locator(".hand .domino").first())).toBeCloseTo(hand, 0);
    expect(await width(main.locator(".domino").first())).toBeGreaterThanOrEqual(least);
    // All nine are on one row.
    const tops = await page.locator(".hand button").evaluateAll((all) => all.map((e) => e.getBoundingClientRect().top));
    expect(new Set(tops).size).toBe(1);
  });
}
