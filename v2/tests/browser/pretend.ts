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

export const player = (name: string, more: Partial<PlayerView> = {}): PlayerView => ({
  name,
  avatar: AVATARS[names.indexOf(name)],
  tiles: 5,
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

export const names = ["Ari", "Reece", "Callie", "Joe", "Ana", "Sam", "Morgan", "Jules"];

/** Ari's view of the table. It's Reece's turn. */
export const view = (players: PlayerView[], hand: Tile[], more: Partial<View> = {}): Screen => ({
  type: "table",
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
