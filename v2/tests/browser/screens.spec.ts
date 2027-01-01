import { type Locator, type Page, expect } from "@playwright/test";
import type { GameEvent, Tile } from "../../src/game/game";
import type { Offer } from "../../src/game/reactions";
import type { Screen, SeatInfo } from "../../src/server/messages";
import { chooseLayout, hideTips, longLine, myTurn, names, open, player, test, view } from "./pretend";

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

const openScores = async (page: Page) => {
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Scores", exact: true }).click();
};

test("looking at the scores doesn't change which tiles are raised", async ({ page, home }) => {
  const players = names.slice(0, 3).map((name) => player(name));
  const raised = page.locator(".hand .raised");
  const { send } = await open(page, home, view(players, [[5, 2]]));
  await expect(page.locator(".hand button")).toHaveCount(1);
  send(view(players, [[8, 1], [5, 2], [4, 0]], { events: [caught] }));
  await expect(raised).toHaveCount(2);
  await openScores(page);
  await page.getByText("Back to the table").click();
  await expect(raised).toHaveCount(2);

  // It's the same if you're caught while you're looking at them.
  await openScores(page);
  const again = { events: [caught, played, caught] };
  send(view(players, [[8, 1], [7, 3], [6, 0], [5, 2], [4, 0]], again));
  await page.getByText("Back to the table").click();
  await expect(raised).toHaveCount(2);
  await expect(page.getByRole("button", { name: "7-3, the tile you drew" })).toBeVisible();

  // On your turn, a tile you drew that fits is picked for you, and stays picked.
  const drew: GameEvent = { type: "drew", seat: 0 };
  const hand: [Tile, number[]][] = [[[9, 2], [0]], [[5, 2], []]];
  send(myTurn(hand, { events: [...again.events, drew] }));
  await expect(page.locator('.hand [aria-pressed="true"]')).toHaveAccessibleName("9-2");
  await openScores(page);
  await page.getByText("Back to the table").click();
  await expect(page.locator('.hand [aria-pressed="true"]')).toHaveAccessibleName("9-2");
});

// You can miss all of it, if your phone is locked from round 1 until round 1 of the next game.
test("a rematch with fewer players starts over, whatever you left open", async ({ page, home }) => {
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  await hideTips(page);
  await chooseLayout(page, "pinwheel");
  await page.setViewportSize({ width: 1000, height: 800 });
  const four = names.slice(0, 4).map((name) => player(name, name === "Joe" ? { line: longLine } : {}));
  const offer: Offer = { about: "shed", seat: 3, event: 0, reactions: ["shock", "applause", "sympathy"] };
  const joePlayed: GameEvent = { type: "played", seat: 3, tile: [2, 5], line: 3 };
  const { send } = await open(page, home, view(four, [[5, 2]]));
  send(view(four, [[5, 2]], { offer, events: [joePlayed] }));
  await expect(page.getByText("dumped a lot of points!")).toBeVisible();
  await page.getByRole("button", { name: /^Show \d+ more tiles$/ }).click();
  await expect(page.getByRole("dialog", { name: "Joe’s line" })).toBeVisible();

  send({ ...view(four.slice(0, 2), [[6, 1]]), game: 2 } as Screen);
  await expect(page.getByRole("button", { name: "6-1", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("dumped a lot of points!")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("your line is at the bottom, and the others are above it in turn order", async ({ page, home }) => {
  await chooseLayout(page, "lines");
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
  const { length } = await page.locator("main, main *").evaluateAll((all) =>
    all.filter((e) => getComputedStyle(e).pointerEvents !== "none"),
  );
  expect(length).toBe(0);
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

test("the scores show the tiles everyone was left holding, but the menu's don't", async ({ page, home }) => {
  const held: Tile[][] = [[[9, 7], [5, 5], [1, 0]], [], [[0, 0]]];
  const players = names.slice(0, 3).map((name, i) => player(name, { held: held[i], total: 40 - i }));
  const points = [27, 0, 0];
  const over = { turn: null, result: { winners: [1], points }, nextDouble: 8 };
  const { send } = await open(page, home, view(players, [[9, 7], [5, 5], [1, 0]], over));
  const row = (name: string) => page.locator(".totals").getByRole("row", { name });
  const table = page.locator(".totals");
  for (const [width, beside] of [[320, false], [411, false], [750, true], [1280, true]] as const) {
    await page.setViewportSize({ width, height: 800 });
    send(view(players, [], over));
    if (await page.getByText("See scores").isVisible()) await page.getByText("See scores").click();
    await expect(table.getByRole("columnheader")).toHaveText([
      "Lowest total wins", "Tiles left", "This round", "Total",
    ]); // prettier-ignore
    const tiles = row("Ari").locator(".domino");
    await expect(tiles).toHaveCount(3);
    expect(await tiles.evaluateAll((all) => all.map((e) => e.ariaLabel))).toEqual(["9-7", "5-5", "1-0"]);
    await expect(row("Callie").getByRole("img", { name: "0-0" })).toBeVisible();
    await expect(row("Reece").locator(".domino")).toHaveCount(0);
    // They're beside the name if there's room, and under it if there isn't.
    const name = (await row("Ari").getByText("Ari").boundingBox())!;
    const tile = (await tiles.first().boundingBox())!;
    expect(tile.y > name.y + name.height, `${width} wide`).toBe(!beside);
  }
  send(view(players.map((p) => ({ ...p, held: [] })), [[5, 2]], { round: 2 }));
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Scores" }).click();
  await expect(table.getByRole("columnheader")).toHaveText(["Lowest total wins", "Total"]);
  await expect(table.locator(".domino")).toHaveCount(0);
});

test("however many tiles they were left holding, nothing runs off the side", async ({ page, home }) => {
  // 18 is the most anyone had in 1,500 rounds between two computers.
  const held = [...longLine, [9, 9]] as Tile[];
  const players = names.map((name) => ({
    ...player(name, { held, total: 188, computer: true, personality: "forgetful" }),
    name: `Grandma ${name} Wilson`,
  }));
  const points = names.map(() => 144);
  const over = { round: 3, turn: null, result: { winners: [0], points }, winners: [0] };
  await open(page, home, view(players, [], over));
  await page.getByText("See scores").click();
  for (const width of [320, 360, 411, 750, 860, 1024, 1280]) {
    await page.setViewportSize({ width, height: 700 });
    const outside = await page.locator(".totals").evaluate((table) => {
      const { left, right } = table.getBoundingClientRect();
      const parts = [...table.querySelectorAll("th, td, .domino, .named")];
      return parts.filter((e) => {
        const box = e.getBoundingClientRect();
        return box.left < left || box.right > right;
      }).length;
    });
    expect(outside, `${width} wide`).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test("if the host removes you, you go home, and the link still works", async ({ page, home }) => {
  const seats: SeatInfo[] = [
    { name: "Ari", avatar: "can", host: true, computer: false, personality: null, offline: false },
  ];
  const { send, sent } = await open(page, home, {
    type: "waitingRoom", theme: "christmas", seat: 0, seats, length: "quick",
  });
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
  const room = { type: "waitingRoom", theme: "christmas", seats, length: "quick" } as const;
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
  await hideTips(page);
  await chooseLayout(page, "lines");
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
  const door: Screen = {
    type: "join", theme: "christmas", started: true, seats, waitingAs: null,
  };
  const { send } = await open(page, home, door);
  const name = page.getByText("Computer 7", { exact: true });
  await expect(name).toBeVisible();
  expect(await name.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  expect(await fits()).toBe(true);

  const points = players.map(() => 99);
  send(view(players, [[5, 2]], { turn: null, result: { winners: [0], points }, nextDouble: 8 }));
  await page.getByText("See scores").click();
  for (const label of await page.locator(".totals .computer-mark").all()) {
    expect(await label.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    await expect(label).toContainText("Forgetful");
  }
  expect(await fits()).toBe(true);
  const table = (await page.locator(".totals").boundingBox())!;
  expect(table.x + table.width).toBeLessThanOrEqual(320);

  await page.setViewportSize({ width: 1280, height: 800 });
  send(view(players, [[5, 2]], { round: 2 }));
  await expect(page.locator(".line")).toHaveCount(8);
  expect(await page.locator("main").evaluate((e) => e.scrollHeight - e.clientHeight)).toBe(0);
});

for (const layout of ["lines", "pinwheel"] as const) {
  for (const count of [2, 4, 5, 6, 8]) {
    test(`nothing runs off the side of a phone with ${count} players in ${layout}`, async ({ page, home }) => {
      await chooseLayout(page, layout);
      const crowded = { tiles: 1, line: longLine, canCallOut: true };
      const players = names.slice(0, count).map((name) => player(name, crowded));
      players[0] = player("Ari", { line: longLine });
      const dropped = { canCallOut: false, penny: true, offline: true, canCover: true };
      players[1] = player("Reece", { ...crowded, ...dropped });
      const talking = names.slice(1, count).map((_, i): GameEvent => ({
        type: "playedElsewhere", seat: i + 1, couldPlayOwn: true,
      }));
      await page.setViewportSize({ width: 320, height: 664 });
      const { send } = await open(page, home, view(players, [[5, 2]]));
      for (const width of [320, 360, 375, 390, 412]) {
        await page.setViewportSize({ width, height: 664 });
        send(view(players, [[5, 2]], { events: [played, ...talking] }));
        await expect(page.getByText("Could play on my own")).toHaveCount(count - 1);
        await expect(page.getByText("Call out")).toHaveCount(count - 2);
        const outside = () =>
          page.locator("main *").evaluateAll(
            (all, width) =>
              all.filter((e) => {
                const { left, right } = e.getBoundingClientRect();
                return left < 0 || right > width;
              }).length,
            width,
          );
        await expect.poll(outside, `${width} wide`).toBe(0);
        // With two players, every tile already shows.
        if (layout === "pinwheel" && count === 2) continue;
        // Opening a line shows every tile.
        await page.getByRole("button", { name: /^Show \d+ more/ }).last().click();
        await expect(page.locator(".tiles.open > .domino")).toHaveCount(longLine.length + 1);
        expect(await outside(), `${width} wide`).toBe(0);
        await page.getByRole("button", { name: /^(Show fewer tiles|Close)$/ }).click();
      }
    });
  }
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
    await chooseLayout(page, "lines");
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

test("a computer's personality hides behind what it says only on a phone", async ({ page, home }) => {
  await chooseLayout(page, "lines");
  const computer = { computer: true, personality: "forgetful" } as const;
  const players = [player("Ari"), player("Reece", computer), player("Joe"), player("Ana")];
  const { send } = await open(page, home, view(players, [[5, 2]]));
  const reece = page.getByRole("region", { name: "Reece’s line" });
  for (const [width, whileTalking] of [[390, false], [750, true], [1280, true]] as const) {
    await page.setViewportSize({ width, height: 688 });
    send(view(players, [[5, 2]]));
    await expect(reece).toContainText("Forgetful");
    send(view(players, [[5, 2]], { events: [{ type: "passed", seat: 1 }] }));
    await expect(reece).toContainText("Passed");
    await expect(reece.getByText("Forgetful")).toHaveCount(whileTalking ? 1 : 0);
  }
});
