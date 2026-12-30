import { type Page, expect } from "@playwright/test";
import { names, open, player, test, view } from "./pretend";

// Music and sound effects (docs/design/sound.md). Nobody can listen here, so these count the notes that
// start.

/** Counts every note, and says whether there's any sound at all yet. */
async function listen(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("tips", JSON.stringify(["arrange", "turn", "openLine"]));
    const counts = Object.assign(window, { contexts: 0, notes: 0 });
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        counts.contexts++;
      }
    };
    const { start } = AudioScheduledSourceNode.prototype;
    AudioScheduledSourceNode.prototype.start = function (...when) {
      counts.notes++;
      start.apply(this, when);
    };
  });
  const read = (what: "contexts" | "notes") =>
    page.evaluate((what) => (window as unknown as Record<string, number>)[what], what);
  /** How many notes start while something happens, and for half a second after. */
  const during = async (action: () => unknown) => {
    const before = await read("notes");
    await action();
    await page.waitForTimeout(500);
    return (await read("notes")) - before;
  };
  return { read, during };
}

const players = names.slice(0, 3).map((name) => player(name));
const table = (more = {}) => view(players, [[5, 2]], more);
const drew = { events: [{ type: "drew", seat: 1 }] };

/** Chooses something from the menu. */
async function choose(page: Page, name: string) {
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name }).click();
}

test("there's no sound until the first tap, and nothing is saved up", async ({ page, home }) => {
  const { read, during } = await listen(page);
  const { send, react } = await open(page, home, table());
  expect(
    await during(() => {
      send(table(drew));
      react({ seat: 1, reaction: "joy" });
    }),
  ).toBe(0);
  expect(await read("contexts")).toBe(0);
  await page.locator("header").click();
  await expect.poll(() => read("contexts")).toBe(1);
  // Music starts by itself.
  await expect.poll(() => read("notes")).toBeGreaterThan(0);
});

test("music and sound effects are muted separately, and stay that way", async ({ page, home }) => {
  const { read, during } = await listen(page);
  const { send, react } = await open(page, home, table());
  await choose(page, "Turn music off");
  await page.waitForTimeout(600);
  expect(await during(() => {})).toBe(0);
  expect(await during(() => react({ seat: 1, reaction: "joy" }))).toBeGreaterThan(0);
  expect(await during(() => send(table(drew)))).toBeGreaterThan(0);

  await choose(page, "Turn sounds off");
  await page.waitForTimeout(300);
  expect(await during(() => react({ seat: 1, reaction: "joy" }))).toBe(0);

  await page.reload();
  await page.locator("header").click();
  expect(await during(() => react({ seat: 1, reaction: "joy" }))).toBe(0);
  await choose(page, "Turn music on");
  await expect.poll(() => read("notes")).toBeGreaterThan(0);
});

test("one button turns all the sound off, and back on", async ({ page, home }) => {
  const { read, during } = await listen(page);
  const { react } = await open(page, home, table());
  const [off, on] = ["off", "on"].map((to) => page.getByRole("button", { name: `Turn all sound ${to}` }));
  await off.click();
  await page.waitForTimeout(600);
  expect(await during(() => react({ seat: 1, reaction: "joy" }))).toBe(0);
  // The menu agrees.
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("button", { name: "Turn music on" })).toBeVisible();
  await page.getByRole("button", { name: "Turn sounds on" }).click();
  // With either one on, it isn't silent.
  await expect(off).toBeVisible();
  await off.click();
  await page.reload();
  await on.click();
  const before = await read("notes");
  await expect.poll(() => read("notes")).toBeGreaterThan(before);
  expect(await during(() => react({ seat: 2, reaction: "joy" }))).toBeGreaterThan(0);
});

test("a phone buzzes when it's your turn, unless the effects are off", async ({ page, home }) => {
  await listen(page);
  await page.addInitScript(() => {
    Object.assign(window, { buzzes: 0 });
    navigator.vibrate = () => !!++(window as unknown as { buzzes: number }).buzzes;
    // Playwright's own calls would count as taps.
    let hasBeenActive = false;
    addEventListener("pointerdown", () => (hasBeenActive = true));
    Object.defineProperty(navigator, "userActivation", { get: () => ({ hasBeenActive }) });
  });
  const buzzes = () => page.evaluate(() => (window as unknown as { buzzes: number }).buzzes);
  const { send } = await open(page, home, table());
  // Not before the first tap.
  send(table({ turn: 0 }));
  await expect(page.getByRole("heading", { name: "Your turn" })).toBeVisible();
  send(table());
  await expect(page.getByRole("heading", { name: "Waiting" })).toBeVisible();
  expect(await buzzes()).toBe(0);
  await page.locator("header .round").click();
  send(table({ turn: 0 }));
  await expect.poll(buzzes).toBe(1);
  send(table());
  await expect(page.getByRole("heading", { name: "Waiting" })).toBeVisible();
  await choose(page, "Turn sounds off");
  send(table({ turn: 0 }));
  await expect(page.getByRole("heading", { name: "Your turn" })).toBeVisible();
  expect(await buzzes()).toBe(1);
});

for (const width of [320, 360, 411]) {
  test(`everything in the top bar fits on one line at ${width} wide`, async ({ page, home }) => {
    await page.setViewportSize({ width, height: 640 });
    const { send } = await open(page, home, table({ round: 10, rounds: 10, bones: 28 }));
    const parts = await page.locator(".table header > :not(.sc-top), .table header button").evaluateAll((all) =>
      all.map((e) => ({ left: e.getBoundingClientRect().left, right: e.getBoundingClientRect().right, height: e.clientHeight })));
    const [round, bones, menu] = parts;
    expect(round.right).toBeLessThanOrEqual(bones.left - 4);
    expect(bones.right).toBeLessThanOrEqual(menu.left);
    expect(menu.right).toBeLessThanOrEqual(width);
    expect(Math.max(round.height, bones.height)).toBeLessThan(30);

    // So does the title in the waiting room.
    const seats = names.slice(0, 3).map((name) => {
      const { avatar, host, computer, personality, offline } = player(name);
      return { name, avatar, host, computer, personality, offline };
    });
    send({ type: "waitingRoom", theme: "july", seat: 0, length: "quick", seats });
    const logo = (await page.locator("header .logo").boundingBox())!;
    expect(logo.height).toBeLessThan(45);
    const right = await page.locator("header .menu").evaluate((e) => e.getBoundingClientRect().left);
    expect(logo.x + logo.width).toBeLessThan(right);
  });
}

test("you can mute from the scores between rounds", async ({ page, home }) => {
  const { during } = await listen(page);
  const over = { turn: null, result: { winners: [0], points: [0, 5, 7] }, nextDouble: 8 };
  await open(page, home, table(over));
  await page.getByText("See scores").click();
  await choose(page, "Turn music off");
  await page.waitForTimeout(600);
  expect(await during(() => {})).toBe(0);
  await expect(page.getByText("Start round 2")).toBeVisible();
});

test("a refresh doesn't play what already happened, and a long gap plays only the end", async ({ page, home }) => {
  await page.addInitScript(() => localStorage.setItem("mute music", "yes"));
  const { during } = await listen(page);
  const { send } = await open(page, home, table({ events: Array(30).fill(drew.events[0]) }));
  await page.locator("header").click();
  expect(await during(() => {})).toBe(0);
  const one = await during(() => send(table({ events: Array(31).fill(drew.events[0]) })));
  expect(one).toBeGreaterThan(0);
  const many = await during(async () => {
    send(table({ events: Array(80).fill(drew.events[0]) }));
    await page.waitForTimeout(1_500);
  });
  expect(many).toBeLessThanOrEqual(4 * one);
});

test("music plays from the waiting room to the end, and not on the home page", async ({ page, home }) => {
  const { read, during } = await listen(page);
  await page.goto(home.href);
  await page.getByRole("button", { name: "Rules" }).click();
  await expect.poll(() => read("contexts")).toBe(1);
  await page.waitForTimeout(500);
  expect(await during(() => {})).toBe(0);
});

test("a browser without Web Audio still works", async ({ page, home }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => Reflect.deleteProperty(window, "AudioContext"));
  const { send, react } = await open(page, home, table());
  await page.locator("header").click();
  send(table(drew));
  react({ seat: 1, reaction: "joy" });
  await choose(page, "Turn music off");
  await choose(page, "Turn sounds off");
  await expect(page.locator(".flight")).toHaveCount(1);
  expect(errors).toEqual([]);
});
