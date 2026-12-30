import { createTestServer } from "@cloudflare/test-server";
import { type Page, expect, test } from "@playwright/test";
import type { GameEvent, Tile } from "../../src/game/game";
import type { PlayerView, View } from "../../src/game/view";
import type { Screen, SeatInfo } from "../../src/server/messages";

// Situations that are hard to reach by playing (§8). A pretend server sends exactly the screen each
// test needs. The page itself is the real one.

const server = createTestServer({ workers: [{ projectDir: "." }] });
let home: URL;
test.beforeAll(async () => void (home = (await server.listen()).url));
test.afterAll(() => server.close());

const code = "abcdefghij";

/** Opens the page, and returns how to send it a screen, and to drop the connection. */
async function open(page: Page, first: Screen) {
  let socket: { send(data: string): void; close(): void };
  const sent: string[] = [];
  await page.routeWebSocket(/api\/games/, (ws) => {
    socket = ws;
    ws.onMessage((data) => {
      sent.push(String(data));
      if (String(data).includes("hello")) send(first);
    });
  });
  const send = (screen: Screen) => socket.send(JSON.stringify({ screen, key: "my key" }));
  await page.goto(new URL(`/g/${code}`, home).href);
  return { send, sent, drop: () => socket.close() };
}

const player = (name: string, more: Partial<PlayerView> = {}): PlayerView => ({
  name,
  tiles: 5,
  line: [[9, 6], [6, 2]],
  penny: false,
  total: 0,
  saidWalking: false,
  canCallOut: false,
  computer: false,
  offline: false,
  host: name === "Ari",
  canCover: false,
  ...more,
});

const names = ["Ari", "Reece", "Callie", "Joe", "Ana", "Sam", "Morgan", "Jules"];

/** Ari's view of the table. It's Reece's turn. */
const view = (players: PlayerView[], hand: Tile[], more: Partial<View> = {}): Screen => ({
  type: "table",
  view: {
    seat: 0,
    round: 1,
    rounds: 3,
    startingDouble: 9,
    turn: 1,
    bones: 9,
    players,
    hand: hand.map((tile) => ({ tile, lines: [] })),
    canDraw: false,
    canPass: false,
    canTakeBack: false,
    canSayWalking: false,
    events: [],
    result: null,
    nextDouble: null,
    winners: null,
    ...more,
  },
});

const played: GameEvent = { type: "played", seat: 2, tile: [1, 2], line: 0 };
const caught: GameEvent = { type: "calledOut", seat: 0, by: 1, right: true, drew: 2 };

test("when you're caught, the two tiles you drew are raised for 5 seconds", async ({ page }) => {
  const players = names.slice(0, 3).map((name) => player(name));
  const { send } = await open(page, view(players, [[5, 2]]));
  await expect(page.locator(".hand button")).toHaveCount(1);
  send(view(players, [[8, 1], [5, 2], [4, 0]], { events: [caught] }));
  await expect(page.locator(".hand .raised")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "8-1, the tile you drew" })).toBeVisible();
  await expect(page.getByRole("button", { name: "5-2", exact: true })).not.toHaveClass(/raised/);
  await expect(page.locator(".hand .raised")).toHaveCount(0, { timeout: 7_000 });
});

test("your line is at the bottom, and the others are above it in turn order", async ({ page }) => {
  const players = names.slice(0, 4).map((name) => player(name));
  await open(page, view(players, [[5, 2]], { seat: 2 }));
  await expect(page.locator(".who strong")).toHaveText(["Joe", "Ari", "Reece", "Callie"]);
});

test("while it's reconnecting, the table can't be tapped", async ({ page }) => {
  const players = names.slice(0, 3).map((name) => player(name, { canCallOut: name === "Reece" }));
  const { sent, drop } = await open(page, view(players, [[5, 2]]));
  await expect(page.getByText("Call out")).toBeVisible();
  await page.routeWebSocket(/api\/games/, () => {});
  drop();
  await expect(page.getByText("Reconnecting")).toBeVisible();
  const { x, y } = (await page.getByText("Call out").boundingBox())!;
  await page.mouse.click(x + 5, y + 5);
  expect(await page.locator("main").evaluate((e) => getComputedStyle(e).pointerEvents)).toBe("none");
  expect(sent.some((data) => data.includes("callOut"))).toBe(false);
});

test("scores are listed lowest first", async ({ page }) => {
  const players = [player("Ari", { total: 30 }), player("Reece", { total: 12 }), player("Joe", { total: 21 })];
  const over = { turn: null, result: { winners: [1], points: [5, 0, 7] }, nextDouble: 8 };
  await open(page, view(players, [[5, 0]], over));
  await page.getByText("See scores").click();
  await expect(page.locator(".totals tbody th")).toHaveText(["Reece", "Joe", "Ari"]);
  await expect(page.locator(".totals .total")).toHaveText(["12", "21", "30"]);
});

test("if the host removes you, you go home, and the link still works", async ({ page }) => {
  const seats: SeatInfo[] = [{ name: "Ari", host: true, computer: false, offline: false }];
  const { send, sent } = await open(page, { type: "waitingRoom", seat: 0, seats, length: "quick" });
  await expect(page.getByText("Start game")).toBeVisible();
  send({ type: "removed" });
  await expect(page.getByText("Create a game")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
  await page.goBack();
  const hello = '{"type":"hello","key":null}';
  await expect.poll(() => sent).toEqual([hello, hello]);
});

const longLine: Tile[] = [
  [9, 8], [8, 8], [8, 3], [3, 6], [6, 5], [5, 5], [5, 7], [7, 2], [2, 2], [2, 0], [0, 4], [4, 4],
  [4, 1], [1, 6], [6, 6], [6, 2], [2, 5],
]; // prettier-ignore

for (const count of [2, 4, 5, 6, 8]) {
  test(`nothing runs off the side of a phone with ${count} players`, async ({ page }) => {
    const crowded = { tiles: 1, line: longLine, canCallOut: true };
    const players = names.slice(0, count).map((name) => player(name, crowded));
    players[0] = player("Ari", { line: longLine });
    const dropped = { canCallOut: false, penny: true, offline: true, canCover: true };
    players[1] = player("Reece", { ...crowded, ...dropped });
    const talking = names.slice(1, count).map((_, i): GameEvent => ({
      type: "playedElsewhere", seat: i + 1, couldPlayOwn: true,
    }));
    const { send } = await open(page, view(players, [[5, 2]]));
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
      await expect(page.locator(".line").last().locator(".laid")).toHaveCount(longLine.length);
      await checkFits();
      await page.getByRole("button", { name: "Show fewer tiles" }).click();
    }
  });
}
