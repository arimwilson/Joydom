import { createTestServer } from "@cloudflare/test-server";
import { type Page, test as base, expect } from "@playwright/test";
import type { Tile } from "../../src/game/game";
import { AVATARS, type PlayerView, type View } from "../../src/game/view";
import type { Reacted, Screen, Update } from "../../src/server/messages";

// A pretend server that sends exactly the screen a test needs. The page itself is the real one.

const code = "abcdefghij";

/** A test with the address of the real page. */
export const test = base.extend<object, { home: URL }>({
  home: [
    async ({}, use) => {
      const server = createTestServer({ workers: [{ projectDir: "." }] });
      await use((await server.listen()).url);
      await server.close();
    },
    { scope: "worker" },
  ],
});

/** Opens the page, and returns how to send it a screen or a reaction, and to drop the connection. */
export async function open(page: Page, home: URL, first: Screen) {
  let socket: { send(data: string): void; close(): void };
  const sent: string[] = [];
  await page.routeWebSocket(/api\/games/, (ws) => {
    socket = ws;
    ws.onMessage((data) => {
      sent.push(String(data));
      if (String(data).includes("hello")) send(first);
    });
  });
  const send = (screen: Screen, more: Partial<Update> = {}) =>
    socket.send(JSON.stringify({ screen, key: "my key", ...more }));
  const react = (reacted: Reacted) => socket.send(JSON.stringify(reacted));
  await page.goto(new URL(`/g/${code}`, home).href);
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  return { send, react, sent, drop: () => socket.close() };
}

/** So that there's as much room for the lines as there ever is. */
export const hideTips = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("tips", '["goal","arrange","turn","myPenny","openLine","callOut"]'));

/** Picks a layout before the page opens, whatever the size of the screen. */
export const chooseLayout = (page: Page, layout: "pinwheel" | "lines") =>
  page.addInitScript((layout) => localStorage.setItem("layout", layout), layout);

export const player = (name: string, more: Partial<PlayerView> = {}): PlayerView => ({
  name,
  avatar: AVATARS[names.indexOf(name)],
  tiles: 5,
  held: [],
  line: [[9, 6], [6, 2]],
  penny: false,
  total: 0,
  saidWalking: false,
  canCallOut: false,
  computer: false,
  personality: null,
  offline: false,
  host: name === "Ari",
  canCover: false,
  ...more,
});

/** The kind of line that doesn't fit on a phone. */
export const longLine: Tile[] = [
  [9, 8], [8, 8], [8, 3], [3, 6], [6, 5], [5, 5], [5, 7], [7, 2], [2, 2], [2, 0], [0, 4], [4, 4],
  [4, 1], [1, 6], [6, 6], [6, 2], [2, 5],
]; // prettier-ignore

export const names = ["Ari", "Reece", "Callie", "Joe", "Ana", "Sam", "Morgan", "Jules"];

/** Ari's view of the table. It's Reece's turn. */
export const view = (players: PlayerView[], hand: Tile[], more: Partial<View> = {}): Screen => ({
  type: "table",
  game: 1,
  theme: "christmas",
  view: {
    seat: 0,
    round: 1,
    rounds: 3,
    startingDouble: 9,
    aimedDouble: 9,
    turn: 1,
    bones: 9,
    players,
    hand: hand.map((tile) => ({ tile, lines: [] })),
    canDraw: false,
    canPass: false,
    canTakeBack: false,
    canSayWalking: false,
    events: [],
    offer: null,
    result: null,
    nextDouble: null,
    winners: null,
    ...more,
  },
});

/** It's Ari's turn, and each of these tiles fits these lines. */
export function myTurn(hand: [Tile, lines: number[]][], more: Partial<View> = {}, count = 4): Screen {
  const players = names.slice(0, count).map((name) => player(name, { penny: name === "Reece" }));
  const lines = hand.map(([tile, lines]) => ({ tile, lines }));
  return view(players, [], { turn: 0, hand: lines, ...more });
}

/** A tile in your hand. */
export const tile = (page: Page, name: string) =>
  page.locator(".hand").getByRole("button", { name });

/** Every play that the page has asked for. */
export const plays = (sent: string[]) =>
  sent.filter((data) => data.includes('"play"')).map((data) => JSON.parse(data));
