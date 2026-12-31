import { createTestServer } from "@cloudflare/test-server";
import { type BrowserContext, type Locator, type Page, expect, test } from "@playwright/test";
import { bindings } from "cf/config";
import { times } from "../../src/server/times";
import { Fingers, handOf, middle, under } from "./touch";

// Playing in real browsers, only by tapping and typing (§12, test 4).

const phone = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true };
const smallPhone = { viewport: { width: 375, height: 553 }, hasTouch: true, isMobile: true };
const tablet = { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true };
const desktop = { viewport: { width: 1280, height: 800 } };

const server = createTestServer({
  workers: [
    { projectDir: ".", envOverrides: { TIMES: bindings.json({ ...times, computerMoves: 150 }) } },
  ],
});
let home: string;

test.beforeAll(async () => {
  home = (await server.listen()).url.href;
});
test.afterAll(() => server.close());

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });

/** Taps on touchscreens, and clicks on a desktop. */
async function tap(target: Locator) {
  const touch = await target.page().evaluate(() => navigator.maxTouchPoints > 0);
  await (touch ? target.tap() : target.click());
}

const isMyTurn = (page: Page) => page.getByRole("heading", { name: "Your turn" }).isVisible();
const roundIsOver = (page: Page) => button(page, "See scores").isVisible();

const hand = (page: Page) => page.locator(".hand button");

/** Whatever this turn needs next: a tap or two, or dragging a tile that fits. */
async function takeTurn(page: Page, drag = false) {
  for (const name of ["Draw", "Pass"]) {
    if (await button(page, name).isVisible()) {
      const before = (await handOf(page)).length;
      await tap(button(page, name));
      if (name === "Draw") await expect(hand(page)).toHaveCount(before + 1);
      else await expect(button(page, name)).toBeHidden();
      return;
    }
  }
  const before = (await handOf(page)).length;
  if (drag) {
    const tile = page.locator(".hand button:not(.gray)").first();
    // Tiles slide to make room for one you've just drawn.
    const moving = () => page.locator(".hand").evaluate((e) => e.getAnimations({ subtree: true }).length);
    await expect.poll(moving).toBe(0);
    // Its spots light up while it's over the lines.
    const fingers = await Fingers.on(page);
    const [from, above] = [await middle(tile), await middle(page.locator("main"))];
    await fingers.down(from);
    await fingers.move(from, above);
    await fingers.move(above, await under(page, page.locator(".spot").first()));
    await fingers.up();
    return expect(hand(page)).toHaveCount(before - 1);
  }
  const picked = page.locator('.hand button[aria-pressed="true"]');
  // A tile you just drew is already picked.
  if (!(await picked.isVisible())) await tap(page.locator(".hand button:not(.gray)").first());
  await tap(button(page, /^(Play .* line|Start the round here)$/).first());
  await expect(hand(page)).toHaveCount(before - 1);
}

/** Plays until the first person can take back a play, and then takes it back. */
async function playAndTakeBack(pages: Page[]) {
  const [ari, reece] = pages;
  const canTakeBack = () => button(ari, "Take back").isVisible();
  for (let i = 0; !(await canTakeBack()); i = (i + 1) % pages.length) {
    if (await isMyTurn(pages[i])) await takeTurn(pages[i]);
  }
  const before = (await handOf(ari)).length;
  await tap(button(ari, "Take back"));
  await expect(hand(ari)).toHaveCount(before + 1);
  await expect(ari.getByText("Took it back")).toBeVisible();
  await expect(reece.getByText("Took it back")).toBeVisible();
  await expect(ari.locator('.hand button[aria-pressed="true"]')).toHaveCount(0);
}

async function playRound(pages: Page[], drag = false) {
  while (!(await roundIsOver(pages[0]))) {
    for (const page of pages) {
      if ((await isMyTurn(page)) && !(await roundIsOver(page))) await takeTurn(page, drag);
    }
  }
}

/** The scores table, as text. */
const standings = (page: Page) =>
  page.locator(".totals tbody tr").evaluateAll((rows) => rows.map((row) => row.textContent));

/** Checks that everyone's tiles on the scores add up to the points beside them. */
async function checkPoints(page: Page) {
  const rows = await page.locator(".totals tbody tr").evaluateAll((rows) =>
    rows.map((row) => ({
      points: Number(row.querySelector(".held + td")!.textContent),
      tiles: [...row.querySelectorAll(".domino")].map((tile) => tile.ariaLabel!),
    })),
  );
  const pips = (tile: string) => tile.split("-").reduce((sum, n) => sum + Number(n), 0);
  for (const { points, tiles } of rows) {
    expect(tiles.reduce((sum, tile) => sum + pips(tile), 0), `${tiles}`).toBe(points);
  }
  expect(rows.some(({ tiles }) => tiles.length > 0)).toBe(true);
}

async function sitDown(page: Page, name: string) {
  await page.getByLabel("Your name").fill(name);
  await tap(button(page, "Sit down"));
}

test("four people play a round on two phones, a tablet, and a desktop", async ({ browser }) => {
  const contexts: BrowserContext[] = [];
  for (const device of [desktop, phone, smallPhone, tablet]) {
    contexts.push(await browser.newContext(device));
  }
  // The desktop and the tablet have the pinwheel, and the phones have lines.
  const pages = await Promise.all(contexts.map((context) => context.newPage()));
  const [ari, reece] = pages;
  const errors: string[] = [];
  for (const page of pages) page.on("pageerror", (error) => errors.push(error.message));

  await ari.goto(home);
  await tap(button(ari, "Create a game"));
  await expect(ari.getByRole("heading", { name: "Pull up a chair" })).toBeVisible();
  await sitDown(ari, "Ari");
  await expect(button(ari, "Start game")).toBeDisabled();
  const link = ari.url();

  for (const [i, name] of ["Reece", "Callie", "Joe"].entries()) {
    const page = pages[i + 1];
    await page.goto(link);
    await expect(page.getByRole("heading", { name: "Ari saved you a seat" })).toBeVisible();
    if (i === 1) {
      await sitDown(page, "reece");
      await expect(page.getByRole("alert")).toContainText("There's already a reece");
    }
    await sitDown(page, name);
    await expect(page.getByText("Waiting for Ari to start")).toBeVisible();
  }
  await tap(button(ari, "Start game"));
  for (const page of pages) await expect(page.getByText("Round 1 of 3")).toBeVisible();
  for (const i of [0, 3]) await expect(pages[i].locator(".pinwheel")).toBeVisible();

  // One goes offline and back.
  await contexts[3].setOffline(true);
  await expect(pages[3].getByText("Reconnecting")).toBeVisible();
  await contexts[3].setOffline(false);
  await expect(pages[3].getByText("Reconnecting")).toBeHidden();

  // One closes and reopens.
  const before = await handOf(reece);
  await reece.close();
  await expect(ari.getByText("offline")).toBeVisible();
  pages[1] = await contexts[1].newPage();
  await pages[1].goto(link);
  await expect(pages[1].getByText("Round 1 of 3")).toBeVisible();
  expect(await handOf(pages[1])).toEqual(before);
  await expect(ari.getByText("offline")).toBeHidden();

  await playAndTakeBack(pages);
  await playRound(pages);
  for (const page of pages) {
    await expect(page.locator("footer h1")).toHaveText(/went out|Nobody can play/);
    await tap(button(page, "See scores"));
  }
  const scores = await standings(ari);
  expect(scores.length).toBe(4);
  for (const page of pages) {
    expect(await standings(page)).toEqual(scores);
    await checkPoints(page);
  }
  await expect(pages[1].getByText("Waiting for Ari to start round 2")).toBeVisible();

  await tap(button(ari, "Start round 2"));
  for (const page of pages) await expect(page.getByText("Round 2 of 3")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a whole one-tap game, by tapping, by dragging, and in the pinwheel, and then another", async ({ browser }) => {
  const page = await (await browser.newContext(phone)).newPage();
  await page.goto(home);
  await tap(button(page, "Quick game"));
  for (let round = 1; round <= 3; round++) {
    await expect(page.getByText(`Round ${round} of 3`)).toBeVisible();
    if (round === 3) {
      await tap(button(page, "Menu"));
      await tap(button(page, "Pinwheel"));
      await expect(page.locator(".pinwheel")).toBeVisible();
    }
    await playRound([page], round > 1);
    await tap(button(page, "See scores"));
    if (round < 3) await tap(button(page, `Start round ${round + 1}`));
  }
  await expect(page.getByText("Final scores")).toBeVisible();
  await expect(page.locator("h1")).toHaveText(/wins?!$/);
  await tap(button(page, "Play again"));

  // The people you invite need to know who's inviting.
  await page.evaluate(() => Object.assign(navigator, { share: async () => {} }));
  await tap(button(page, "Share link"));
  await page.getByLabel("Your name").fill("Ari");
  await tap(button(page, "Share link"));
  await expect(page.getByText("Ari", { exact: true })).toBeVisible();
  await tap(button(page, "Start game"));
  await expect(page.getByText("Round 1 of 3")).toBeVisible();
});
