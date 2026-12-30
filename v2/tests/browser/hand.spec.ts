import { type Locator, type Page, expect } from "@playwright/test";
import type { GameEvent, Tile } from "../../src/game/game";
import type { View } from "../../src/game/view";
import type { Screen } from "../../src/server/messages";
import { names, open, player, test, view } from "./pretend";
import { Fingers, handOf, middle, under } from "./touch";

// Dragging, arranging your hand, and tips (docs/design/hand.md), with real touches and a mouse.

const phone = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true };

/** It's Ari's turn, and each of these tiles fits these lines. */
function myTurn(hand: [Tile, lines: number[]][], more: Partial<View> = {}, count = 4): Screen {
  const players = names.slice(0, count).map((name) => player(name, { penny: name === "Reece" }));
  const lines = hand.map(([tile, lines]) => ({ tile, lines }));
  return view(players, [], { turn: 0, hand: lines, ...more });
}
const fits = myTurn([[[8, 7], [0]], [[6, 2], [0, 1]], [[5, 1], []], [[4, 3], []]]);

const line = (page: Page, seat: number) => page.locator(`[data-line="${seat}"]`);
const tile = (page: Page, name: string) => page.locator(".hand").getByRole("button", { name });
/** Presses the mouse on a tile. */
async function grab(page: Page, name: string) {
  const { x, y } = await middle(tile(page, name));
  await page.mouse.move(x, y);
  await page.mouse.down();
  return { x, y };
}
const plays = (sent: string[]) => sent.filter((data) => data.includes('"play"')).map((data) => JSON.parse(data));

test.describe("on a phone", () => {
  test.use(phone);

  test("drag a tile to a line to play it", async ({ page, home }) => {
    const { sent } = await open(page, home, fits);
    const fingers = await Fingers.on(page);
    const from = await middle(tile(page, "6-2"));
    const to = await under(page, line(page, 1));
    await fingers.down(from);
    await fingers.move(from, to);
    await expect(page.locator(".ghost")).toBeVisible();
    await expect(line(page, 1)).toHaveClass(/under/);
    // It lights up where it fits, just as tapping it does. Each line is one target.
    await expect(page.locator(".spot")).toHaveCount(2);
    await expect(page.locator(".fits")).toHaveCount(2);
    const outline = (each: Locator) => each.evaluate((e) => getComputedStyle(e).outlineStyle);
    expect(await outline(line(page, 0))).toBe("dashed");
    expect(await outline(line(page, 1))).toBe("solid");
    expect(await outline(page.locator(".spot span").first())).toBe("none");
    // It's as big as it is in your hand.
    const size = (each: Locator) => each.evaluate((e) => e.clientWidth);
    expect(await size(page.locator(".ghost .domino"))).toBe(await size(page.locator(".held .domino")));
    expect(plays(sent)).toEqual([]);
    await fingers.up();
    await expect.poll(() => plays(sent)).toEqual([{ type: "play", tile: [6, 2], line: 1 }]);
  });

  test("a tile that doesn't fit goes back, and the message says why", async ({ page, home }) => {
    const { sent, send } = await open(page, home, fits);
    const fingers = await Fingers.on(page);
    await fingers.drag(await middle(tile(page, "5-1")), await under(page, line(page, 2)));
    await expect.poll(() => plays(sent)).toEqual([{ type: "play", tile: [5, 1], line: 2 }]);
    send(fits, { refused: "That tile doesn't fit there" });
    await expect(page.getByRole("alert")).toContainText("doesn't fit there");
    await expect(page.locator(".ghost")).toHaveCount(0);
    await expect(page.locator(".held")).toHaveCount(0);
    expect(await handOf(page)).toEqual(["8-7", "6-2", "5-1", "4-3"]);
  });

  test("your order lasts through a refresh, a draw, and a take-back", async ({ page, home }) => {
    const { send } = await open(page, home, fits);
    const fingers = await Fingers.on(page);
    const last = await middle(tile(page, "4-3"));
    // Straight across, so the tile floats above your hand the whole way.
    await fingers.drag(await middle(tile(page, "8-7")), { x: last.x + 14, y: last.y });
    await expect.poll(() => handOf(page)).toEqual(["6-2", "5-1", "4-3", "8-7"]);
    await page.reload();
    await expect.poll(() => handOf(page)).toEqual(["6-2", "5-1", "4-3", "8-7"]);

    const drew = myTurn([[[9, 9], []], [[8, 7], [0]], [[6, 2], []], [[5, 1], []], [[4, 3], []]]);
    send(drew);
    await expect.poll(() => handOf(page)).toEqual(["6-2", "5-1", "4-3", "8-7", "9-9"]);
    send(myTurn([[[9, 9], []], [[8, 7], [0]], [[6, 2], []], [[4, 3], []]]));
    await expect.poll(() => handOf(page)).toEqual(["6-2", "4-3", "8-7", "9-9"]);
    send(drew);
    await expect.poll(() => handOf(page)).toEqual(["6-2", "5-1", "4-3", "8-7", "9-9"]);

    // A new round is sorted, and so is a new game.
    send(myTurn([[[7, 1], []], [[6, 2], []], [[8, 7], []]], { round: 2 }));
    await expect.poll(() => handOf(page)).toEqual(["7-1", "6-2", "8-7"]);
  });

  test("while it isn't your turn, you can still arrange your hand", async ({ page, home }) => {
    const { sent } = await open(page, home, myTurn([[[8, 7], []], [[6, 2], []], [[5, 1], []]], { turn: 1 }));
    const fingers = await Fingers.on(page);
    const first = await middle(tile(page, "8-7"));
    await fingers.drag(await middle(tile(page, "5-1")), { x: first.x - 10, y: first.y });
    await expect.poll(() => handOf(page)).toEqual(["5-1", "8-7", "6-2"]);
    expect(plays(sent)).toEqual([]);
  });

  test("tapping a tile and then a spot still works", async ({ page, home }) => {
    const { sent } = await open(page, home, fits);
    await tile(page, "8-7").tap();
    await expect(tile(page, "8-7")).toHaveAttribute("aria-pressed", "true");
    // A finger that wobbles a little is still tapping.
    const fingers = await Fingers.on(page);
    const at = await middle(tile(page, "6-2"));
    await fingers.down(at);
    await fingers.move(at, { x: at.x + 4, y: at.y + 3 });
    await fingers.up();
    await expect(page.locator(".ghost")).toHaveCount(0);
    await tile(page, "8-7").tap();
    await page.getByRole("button", { name: "Play 8-7 on your line" }).tap();
    await expect.poll(() => plays(sent)).toEqual([{ type: "play", tile: [8, 7], line: 0 }]);
  });

  test("tapping anywhere on a line that fits plays the tile there", async ({ page, home }) => {
    const { sent } = await open(page, home, fits);
    const name = (seat: number) => line(page, seat).locator("strong");
    // With nothing picked, nothing happens.
    await name(1).tap();
    await tile(page, "6-2").tap();
    // Nor where it doesn't fit.
    await name(2).tap();
    await name(1).tap();
    await expect.poll(() => plays(sent)).toEqual([{ type: "play", tile: [6, 2], line: 1 }]);
  });

  test("a second finger changes nothing, and an interruption puts the tile back", async ({ page, home }) => {
    const { sent } = await open(page, home, fits);
    const fingers = await Fingers.on(page);
    const from = await middle(tile(page, "8-7"));
    const other = await middle(tile(page, "4-3"));
    await fingers.down(from);
    await fingers.move(from, { x: from.x + 30, y: from.y - 60 });
    await fingers.down({ x: from.x + 30, y: from.y - 60 }, other);
    await fingers.move({ x: from.x + 30, y: from.y - 60 }, await under(page, line(page, 0)), [other]);
    await expect(page.locator(".ghost")).toHaveCount(1);
    await expect(page.locator(".held")).toHaveAttribute("aria-label", /^8-7/);
    await fingers.interrupt();
    await expect(page.locator(".ghost")).toHaveCount(0);
    expect(await handOf(page)).toEqual(["8-7", "6-2", "5-1", "4-3"]);
    expect(plays(sent)).toEqual([]);
  });

  test("swiping the lines scrolls them, and moves no tile", async ({ page, home }) => {
    await page.setViewportSize({ width: 320, height: 520 });
    const eight = myTurn([[[8, 7], [0]], [[5, 1], []]], {}, 8);
    const { sent } = await open(page, home, eight);
    const main = page.locator("main");
    const scrolled = () => main.evaluate((e) => e.scrollTop);
    // It's your turn, so your line is in view.
    await expect.poll(scrolled).toBeGreaterThan(10);
    const fingers = await Fingers.on(page);
    await fingers.drag({ x: 160, y: 80 }, { x: 160, y: 220 });
    await expect.poll(scrolled).toBe(0);
    await fingers.drag({ x: 160, y: 220 }, { x: 160, y: 80 });
    await expect.poll(scrolled).toBeGreaterThan(10);
    await expect(page.locator(".ghost")).toHaveCount(0);

    // Dragging a tile to the top edge scrolls back up.
    const from = await middle(tile(page, "8-7"));
    const top = (await main.boundingBox())!.y + 10;
    await fingers.down(from);
    await fingers.move(from, { x: 160, y: top + 50 });
    await expect.poll(scrolled).toBe(0);
    await fingers.interrupt();

    // Your line is scrolled out of sight now, below the title. A tile let go there goes back.
    const title = await middle(page.locator("footer h1"));
    const { height } = (await tile(page, "8-7").boundingBox())!;
    await fingers.drag(from, { x: title.x, y: title.y + height / 2 - 8 });
    await expect(page.locator(".ghost")).toHaveCount(0);
    expect(plays(sent)).toEqual([]);
  });

  test("on a phone held sideways, dragging to the top scrolls the page", async ({ page, home }) => {
    await page.setViewportSize({ width: 664, height: 390 });
    const { sent } = await open(page, home, fits);
    await expect(page.locator(".hand")).toBeVisible();
    await page.evaluate(() => scrollTo(0, 9_999));
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(50);
    const fingers = await Fingers.on(page);
    const from = await middle(tile(page, "6-2"));
    await fingers.down(from);
    await fingers.move(from, { x: 200, y: 60 });
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect.poll(() => page.locator("main").evaluate((e) => e.scrollTop)).toBe(0);
    await fingers.move({ x: 200, y: 60 }, await under(page, line(page, 1)));
    await fingers.up();
    await expect.poll(() => plays(sent)).toEqual([{ type: "play", tile: [6, 2], line: 1 }]);
  });
});

test("if your turn comes in the middle of a drag, the places it fits light up", async ({ page, home }) => {
  const waiting = myTurn([[[8, 7], []], [[6, 2], []]], { turn: 1 });
  const { send } = await open(page, home, waiting);
  const from = await grab(page, "8-7");
  await page.mouse.move(from.x, from.y - 200, { steps: 4 });
  send(waiting);
  await expect(page.locator(".spot")).toHaveCount(0);
  send(myTurn([[[8, 7], [0, 1]], [[6, 2], []]]));
  await expect(page.locator(".spot")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(page.locator(".spot")).toHaveCount(0);
});

test("with a mouse on a desktop", async ({ page, home }) => {
  const { sent, send } = await open(page, home, fits);
  // Letting go where it started isn't a click.
  const { x, y } = await grab(page, "8-7");
  await page.mouse.move(x + 60, y - 40, { steps: 4 });
  await page.mouse.move(x + 1, y + 1, { steps: 4 });
  await page.mouse.up();
  await expect(tile(page, "8-7")).toHaveAttribute("aria-pressed", "false");
  await tile(page, "8-7").click();
  await expect(tile(page, "8-7")).toHaveAttribute("aria-pressed", "true");

  await grab(page, "4-3");
  const first = await middle(tile(page, "8-7"));
  await page.mouse.move(first.x - 20, first.y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => handOf(page)).toEqual(["4-3", "8-7", "6-2", "5-1"]);

  await grab(page, "8-7");
  await page.mouse.move(300, 300, { steps: 3 });
  await page.keyboard.press("Escape");
  await expect(page.locator(".ghost")).toHaveCount(0);
  await page.mouse.up();
  expect(plays(sent)).toEqual([]);

  await grab(page, "8-7");
  const mine = await middle(line(page, 0));
  await page.mouse.move(mine.x, mine.y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => plays(sent)).toEqual([{ type: "play", tile: [8, 7], line: 0 }]);
  // It waits on the line until the server answers.
  await expect(page.locator(".ghost")).toBeVisible();
  send(myTurn([[[6, 2], []]], { turn: 1 }), { refused: null });
  await expect(page.locator(".ghost")).toHaveCount(0);
});

test("each tip shows once, and never covers the lines or your hand", async ({ page, home }) => {
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 664 });
    await page.evaluate(() => localStorage.clear()).catch(() => {});
    const { send } = await open(page, home, fits);
    const tip = page.locator(".tip");
    await expect(tip).toContainText("Tap a tile");
    const checkClear = async () => {
      const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
      const [main, strip, footer] = [await box("main"), await box(".tip"), await box("footer")];
      expect(strip.y).toBeGreaterThanOrEqual(main.y + main.height - 1);
      expect(strip.y + strip.height).toBeLessThanOrEqual(footer.y + 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    };
    await checkClear();
    // It's still there after you look at the scores, until you close it.
    await page.getByRole("button", { name: "Menu" }).click();
    await page.getByRole("button", { name: "Scores" }).click();
    await page.getByRole("button", { name: "Back to the table" }).click();
    await expect(tip).toContainText("Tap a tile");
    await page.getByRole("button", { name: "Close this tip" }).click();
    await expect(tip).toHaveCount(0);

    send(myTurn([[[5, 1], []]], { canDraw: true }));
    await expect(tip).toContainText("Nothing you have fits. Draw a tile");
    await checkClear();
    send(myTurn([[[5, 1], []]], { turn: 1, canSayWalking: true }));
    await expect(tip).toContainText("Joyce’s rule: one tile left");
    await checkClear();
    send(myTurn([[[5, 1], []]], { turn: 1 }));
    await expect(tip).toContainText("Be the first to play all your tiles");
    await checkClear();
    await page.getByRole("button", { name: "Close this tip" }).click();
    send(myTurn([[[5, 1], []]], { turn: 1 }));
    await expect(tip).toContainText("drag your tiles");
    send(myTurn([[[5, 1], []]], { canDraw: true }));
    await expect(tip).toHaveCount(0);
    // The first screen again. You've seen its first tip, so the next one that matters shows.
    await page.reload();
    await expect(tip).toContainText("A penny means");
  }
});

test("when it's your turn, the tiles you can play stand up, and the tab says so", async ({ page, home }) => {
  const { send } = await open(page, home, myTurn([[[8, 7], []], [[6, 2], []], [[5, 1], []]], { turn: 1 }));
  const height = async (name: string) => (await tile(page, name).boundingBox())!.y;
  await expect(tile(page, "8-7")).toBeVisible();
  await expect(page).toHaveTitle("Joyce Dominoes");
  const before = await height("8-7");
  send(fits);
  await expect(page).toHaveTitle("Your turn · Joyce Dominoes");
  await expect.poll(() => height("8-7")).toBeLessThan(before - 4);
  expect(await height("5-1")).toBeCloseTo(before, 0);
  // The one you pick stands out from the rest.
  await tile(page, "6-2").click();
  const tilt = (name: string) => tile(page, name).evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).b);
  await expect.poll(() => tilt("6-2")).toBeLessThan(0);
  expect(await tilt("8-7")).toBe(0);
  // It says so on the scores, too.
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Scores" }).click();
  await expect(page).toHaveTitle("Your turn · Joyce Dominoes");
  send(myTurn([[[8, 7], []]], { turn: 1 }));
  await expect(page).toHaveTitle("Joyce Dominoes");
});

test("the strip explains a surprising start before it gives any tips", async ({ page, home }) => {
  const events: GameEvent[] = [{ type: "started", seat: 1, tile: [7, 7] }];
  const start = { startingDouble: 7, events, turn: 2 };
  await page.setViewportSize({ width: 360, height: 740 });
  const { send } = await open(page, home, myTurn([[[8, 5], []]], start));
  const strip = page.locator(".tip");
  await expect(strip).toHaveText("Nobody had the double 9, so the double 7 starts. We’ll try the 9 again next round.");
  expect(await strip.evaluate((e) => e.scrollHeight <= e.clientHeight)).toBe(true);
  await page.getByRole("button", { name: "Close this tip" }).click();
  await expect(strip).toHaveCount(0);
  // The first tip a new player sees is how to win.
  events.push({ type: "passed", seat: 2 });
  send(myTurn([[[8, 5], []]], { ...start, turn: 3 }));
  await expect(strip).toHaveText("Be the first to play all your tiles. The pips you’re left holding count against you.");
});

test("it works on an older iPhone or iPad", async ({ page, home }) => {
  await page.addInitScript(() => {
    for (const name of ["toSorted", "toReversed", "toSpliced", "with"]) delete (Array.prototype as never)[name];
  });
  await open(page, home, fits);
  await expect(tile(page, "8-7")).toBeVisible();
});
