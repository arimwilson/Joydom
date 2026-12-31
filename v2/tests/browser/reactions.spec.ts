import { type Locator, type Page, expect } from "@playwright/test";
import type { GameEvent, Tile } from "../../src/game/game";
import type { Offer } from "../../src/game/reactions";
import { AVATARS, type Avatar, type View } from "../../src/game/view";
import type { Screen, SeatInfo } from "../../src/server/messages";
import { chooseLayout, hideTips, names, open, player, test, view } from "./pretend";

// Avatars and reactions (docs/design/reactions.md).

const seat = (name: string, avatar: Avatar): SeatInfo => ({
  name, avatar, host: name === "Ari", computer: false, personality: null, offline: false,
}); // prettier-ignore
const door = (...seats: SeatInfo[]): Screen => ({
  type: "join", theme: "christmas", started: false, seats, waitingAs: null,
}); // prettier-ignore
const players = names.slice(0, 4).map((name) => player(name));
const table = (offer: Offer | null = null, round = 1) => view(players, [[5, 2]], { offer, round });
const blocked: Offer = { about: "blocked", seat: 1, event: 3, reactions: ["sadness", "shock", "joy"] };

const pick = (page: Page, name: string | RegExp) => page.getByRole("radio", { name });
const bar = (page: Page) => page.getByRole("group", { name: "React" });
const smiley = (page: Page) => page.locator(".smiley");
const phone = { width: 390, height: 844 };
const reacted = (sent: string[]) =>
  sent.map((data) => JSON.parse(data)).filter(({ type }) => type === "react").map(({ reaction }) => reaction);

test("pick an avatar that nobody has, and it's yours next time too", async ({ page, home }) => {
  const { sent, send } = await open(page, home, door(seat("Ari", "can"), seat("Reece", "pelican")));
  await expect(pick(page, "pelican, taken")).toBeDisabled();
  await expect(page.locator('[aria-checked="true"]')).toHaveCount(1);
  await expect(page.locator('[aria-checked="true"]')).toBeEnabled();
  await pick(page, "crab").click();
  await page.getByLabel("Your name").fill("Sam");
  await page.getByRole("button", { name: "Sit down" }).click();
  await expect.poll(() => sent.at(-1)).toBe('{"type":"join","name":"Sam","avatar":"crab"}');
  send(door(seat("Ari", "can")));
  await page.reload();
  await expect(pick(page, "crab")).toBeChecked();
});

test("if someone has your usual avatar, you start with another", async ({ page, home }) => {
  await page.addInitScript(() => localStorage.setItem("avatar", "crab"));
  await open(page, home, door(seat("Ari", "crab")));
  await expect(pick(page, "crab, taken")).not.toBeChecked();
  await expect(page.locator('[aria-checked="true"]')).toBeEnabled();
});

test("one tap reacts, as often as you like", async ({ page, home }) => {
  await hideTips(page);
  const { sent } = await open(page, home, table());
  await expect(bar(page).getByRole("button")).toHaveCount(8);
  // Nothing answers a reaction, and it doesn't wait for an answer to anything else.
  for (const name of ["Joy", "Hurry up", "Joy"]) {
    await bar(page).getByRole("button", { name }).click({ delay: 400 });
  }
  await expect.poll(() => reacted(sent)).toEqual(["joy", "hurry", "joy"]);
});

test("you can react while the game hasn't answered something else", async ({ page, home }) => {
  await hideTips(page);
  const { sent } = await open(page, home, view(players, [[5, 2]], { turn: 0, canDraw: true }));
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Draw" }).click();
  await bar(page).getByRole("button", { name: "Shock" }).click();
  await expect.poll(() => reacted(sent)).toEqual(["shock"]);
});

test("faces change on the scores, too", async ({ page, home }) => {
  await hideTips(page);
  const { react } = await open(page, home, table());
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Scores" }).click();
  react({ seat: 2, reaction: "shock" });
  await expect(page.locator('.totals [data-avatar="2"]')).toHaveClass(/jumping/);
});

test("everyone's face changes when they react, and changes back", async ({ page, home }) => {
  await hideTips(page);
  const { react } = await open(page, home, table());
  const face = page.locator('[data-avatar="2"]');
  const happy = await face.innerHTML();
  react({ seat: 2, reaction: "shock" });
  await expect(face).toHaveClass(/jumping/);
  expect(await face.innerHTML()).not.toBe(happy);
  await expect(page.locator(".flight")).toHaveCount(1);
  // It starts from their avatar.
  const [from, at] = [(await page.locator(".flight").boundingBox())!, (await face.boundingBox())!];
  expect(Math.abs(from.x - at.x)).toBeLessThan(80);
  await expect(page.locator(".flight")).toHaveCount(0, { timeout: 6_000 });
  expect(await face.innerHTML()).toBe(happy);
});

test("a storm takes two people, and grows", async ({ page, home }) => {
  await hideTips(page);
  const { react } = await open(page, home, table());
  for (let i = 0; i < 4; i++) react({ seat: 1, reaction: "joy" });
  await expect(page.locator(".flight")).toHaveCount(4);
  await expect(page.locator(".storm")).toHaveCount(0);
  react({ seat: 2, reaction: "laughter" });
  await expect(page.locator(".storm")).toHaveCount(6);
  react({ seat: 3, reaction: "applause" });
  await expect(page.locator(".storm")).toHaveCount(6 + 9);
  for (let i = 0; i < 20; i++) react({ seat: i % 4, reaction: "joy" });
  await expect(page.locator(".flight")).toHaveCount(26);
  expect(await page.locator(".storm").count()).toBe(60);
  // It never gets in the way.
  await page.getByRole("button", { name: "Menu" }).click({ timeout: 1_000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("with the reduced motion setting on, nothing flies", async ({ page, home }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await hideTips(page);
  const { react } = await open(page, home, table());
  for (let i = 0; i < 6; i++) react({ seat: i % 3, reaction: "joy" });
  await expect(page.locator(".flight")).toHaveCount(6);
  await expect(page.locator(".flight").first()).toBeVisible();
  await expect(page.locator(".storm").first()).toBeHidden();
  const moving = () => document.getAnimations().length;
  expect(await page.evaluate(moving)).toBe(0);
});

test("an offer takes the bar's place until you react or close it", async ({ page, home }) => {
  await hideTips(page);
  const { send, sent } = await open(page, home, table());
  const heightOf = () => bar(page).evaluate((e: HTMLElement) => e.offsetHeight);
  const height = await heightOf();
  send(table(blocked));
  await expect(bar(page)).toContainText("You’re blocked!");
  await expect(bar(page)).toContainText("Only you see this");
  // Nothing else moves.
  expect(await heightOf()).toBe(height);
  // A tap that was meant for the bar does nothing.
  await bar(page).getByRole("button", { name: "Shock" }).click();
  expect(reacted(sent)).toEqual([]);
  await page.waitForTimeout(400);
  await bar(page).getByRole("button", { name: "Joy" }).click();
  await expect.poll(() => reacted(sent)).toEqual(["joy"]);
  await expect(bar(page).getByRole("button")).toHaveCount(8, { timeout: 1_000 });

  // The same one doesn't come back, but the next one does.
  send(table(blocked));
  await expect(bar(page).getByRole("button")).toHaveCount(8);
  send(table({ about: "out", seat: 0, event: 9, reactions: ["joy", "sneaky", "sympathy"] }));
  await expect(bar(page)).toContainText("went out!");
  await expect(bar(page)).not.toContainText("Only you see this");
  await page.getByRole("button", { name: "Don’t react" }).click();
  await expect(bar(page).getByRole("button")).toHaveCount(8);
  // Time doesn't close it. A newer one takes its place, and the next round clears it.
  send(table({ ...blocked, event: 11 }));
  await page.waitForTimeout(9_000);
  await expect(bar(page)).toContainText("blocked");
  send(table({ about: "shed", seat: 2, event: 14, reactions: ["shock", "applause", "sympathy"] }));
  await expect(bar(page)).toContainText("dumped a lot of points!");
  send(table(null, 2));
  await expect(bar(page).getByRole("button")).toHaveCount(8);
});

test("on a phone, the reactions start closed, and stay how you leave them", async ({ page, home }) => {
  await hideTips(page);
  await page.setViewportSize(phone);
  const { sent } = await open(page, home, table());
  const linesHeight = () => page.locator("main").evaluate((e) => e.clientHeight);
  await expect(smiley(page)).toHaveAttribute("aria-expanded", "false");
  await expect(bar(page)).toHaveCount(0);
  const closed = await linesHeight();
  await smiley(page).click();
  await expect(bar(page).getByRole("button")).toHaveCount(8);
  expect(await linesHeight()).toBeLessThan(closed - 40);
  // It stays open after you react.
  await page.waitForTimeout(400);
  await bar(page).getByRole("button", { name: "Joy" }).click();
  await expect.poll(() => reacted(sent)).toEqual(["joy"]);
  await expect(bar(page)).toBeVisible();
  await page.reload();
  await expect(bar(page).getByRole("button")).toHaveCount(8);
  await smiley(page).click();
  await expect(bar(page)).toHaveCount(0);
  await page.reload();
  await expect(smiley(page)).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  // They're always open on the scores, where there's room.
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Scores" }).click();
  await expect(bar(page).getByRole("button")).toHaveCount(8);
});

test("if the reactions are closed, the smiley wiggles until you look at an offer", async ({ page, home }) => {
  await hideTips(page);
  await page.setViewportSize(phone);
  const { send, sent } = await open(page, home, table());
  const look = () => smiley(page).evaluate((e) => {
    const { backgroundColor, animationName, animationIterationCount } = getComputedStyle(e);
    return [backgroundColor, animationName, animationIterationCount];
  });
  await expect(smiley(page)).toHaveAccessibleName("Reactions");
  expect((await look())[1]).toBe("none");

  send(table(blocked));
  await expect(smiley(page)).toHaveAccessibleName("You’re blocked! Only you see this React");
  await expect(bar(page)).toHaveCount(0);
  const [yellow, ...wiggle] = await look();
  expect(wiggle).toEqual(["wiggle", "infinite"]);
  await smiley(page).click();
  await expect(bar(page)).toContainText("You’re blocked!");
  expect(await bar(page).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(yellow);
  expect((await look())[1]).toBe("none");
  // Reacting closes it again.
  await page.waitForTimeout(400);
  await bar(page).getByRole("button", { name: "Shock" }).click();
  await expect.poll(() => reacted(sent)).toEqual(["shock"]);
  await expect(bar(page)).toHaveCount(0);
  await expect(smiley(page)).toHaveAccessibleName("Reactions");

  // So does the smiley, and so does taking the play back.
  send(table({ ...blocked, event: 5 }));
  await smiley(page).click();
  await page.waitForTimeout(400);
  await smiley(page).click();
  await expect(bar(page)).toHaveCount(0);
  await expect(smiley(page)).toHaveAccessibleName("Reactions");
  send(table({ ...blocked, event: 7 }));
  await smiley(page).click();
  await expect(bar(page)).toContainText("blocked");
  const events: GameEvent[] = [...Array(8).fill({ type: "drew", seat: 1 }), { type: "tookBack", seat: 1 }];
  send(view(players, [[5, 2]], { events }));
  await expect(bar(page)).toHaveCount(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  send(table({ ...blocked, event: 12 }));
  await expect(smiley(page)).toHaveClass(/news/);
  expect(await look()).toEqual([yellow, "none", "1"]);
});

test("a quick tapper can react right after opening the bar, and can't lose an offer", async ({ page, home }) => {
  await hideTips(page);
  await page.setViewportSize(phone);
  const { send, sent } = await open(page, home, table());
  await smiley(page).click();
  await bar(page).getByRole("button", { name: "Joy" }).click();
  await expect.poll(() => reacted(sent)).toEqual(["joy"]);
  // When an offer takes the bar's place under your finger, that tap still does nothing.
  send(table(blocked));
  await expect(bar(page)).toContainText("blocked");
  await bar(page).getByRole("button", { name: "Shock" }).click();
  expect(reacted(sent)).toEqual(["joy"]);
  await page.getByRole("button", { name: "Don’t react" }).click();
  await smiley(page).click();
  await expect(bar(page)).toHaveCount(0);

  send(table({ ...blocked, event: 5 }));
  await expect(smiley(page)).toHaveClass(/news/);
  await smiley(page).dblclick();
  await expect(bar(page)).toContainText("blocked");
  await bar(page).getByRole("button", { name: "Shock" }).click();
  await expect.poll(() => reacted(sent)).toEqual(["joy", "shock"]);
});

for (const width of [320, 360, 411, 750, 1280]) {
  test(`at ${width} wide, nothing touches the smiley, and it never moves`, async ({ page, home }) => {
    await hideTips(page);
    await page.setViewportSize({ width, height: 800 });
    const long = players.map((each) => ({ ...each, name: "Christopher" }));
    const { send } = await open(page, home, view(long, [[5, 2]]));
    const box = async (part: Locator) => (await part.boundingBox())!;
    const { x, y } = await box(smiley(page));
    // Opening or closing the bar moves everything else.
    for (const _ of ["one", "the other"]) {
      await smiley(page).click();
      expect(await box(smiley(page))).toMatchObject({ x, y });
    }
    const nine = Array.from({ length: 9 }, (_, i): Tile => [i, 0]);
    for (const [hand, more] of [
      [[[5, 2]], { canSayWalking: true, canTakeBack: true }],
      [[[5, 2]], { canTakeBack: true }],
      [nine, { turn: 0, canDraw: true }],
      [nine, { turn: 0, canPass: true }],
      [nine, { turn: null, result: { winners: [1], points: [5, 0, 7, 9] } }],
      // You went out, so your hand is empty.
      [[], { turn: null, result: { winners: [0], points: [0, 5, 7, 9] } }],
    ] as [Tile[], Partial<View>][]) {
      send(view(long, hand, more));
      const about = JSON.stringify(more);
      await expect(page.locator(".actions button")).toHaveCount(Object.keys(more).filter((key) => key !== "turn").length);
      const face = await box(smiley(page));
      expect(face.x, about).toBeCloseTo(x, 0);
      // Nine tiles can take two rows, which moves everything above them.
      if (hand.length < 9) expect(face.y, about).toBeCloseTo(y, 0);
      expect(face.x + face.width, about).toBeLessThanOrEqual(width);
      for (const other of await page.locator("footer :is(h1, .hand button, .actions button)").all()) {
        const at = await box(other);
        const apart = at.x + at.width <= face.x || at.x >= face.x + face.width || at.y + at.height <= face.y || at.y >= face.y + face.height;
        expect(apart, `${about} ${await other.textContent()}`).toBe(true);
        expect(at.x + at.width, about).toBeLessThanOrEqual(width);
      }
    }
  });
}

test("an offer lasts while you look at the scores, but not after a take-back", async ({ page, home }) => {
  await hideTips(page);
  const { send } = await open(page, home, table());
  send(table(blocked));
  await expect(bar(page)).toContainText("blocked");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Scores" }).click();
  await expect(bar(page)).toContainText("blocked");
  await page.getByRole("button", { name: "Back to the table" }).click();
  await expect(bar(page)).toContainText("blocked");
  // Something else can happen before the page hears about it.
  const events: GameEvent[] = [
    ...Array(4).fill({ type: "drew", seat: 1 }),
    { type: "tookBack", seat: 1 },
    { type: "saidWalking", seat: 2 },
  ];
  send(view(players, [[5, 2]], { events }));
  await expect(bar(page).getByRole("button")).toHaveCount(8, { timeout: 1_000 });
});

test("every offer fits on the smallest phone, even with the longest name", async ({ page, home }) => {
  await hideTips(page);
  await page.addInitScript(() => localStorage.setItem("reactions", "open"));
  await page.setViewportSize({ width: 320, height: 568 });
  const long = players.map((each) => ({ ...each, name: `${each.name} ${"W".repeat(20)}`.slice(0, 20) }));
  const { send } = await open(page, home, view(long, [[5, 2]]));
  const kinds = ["opened", "blocked", "twoAtOnce", "gotAway", "out", "shed", "caught"] as const;
  const checkAll = async (first: number) => {
    for (const [i, about] of kinds.entries()) {
      send(view(long, [[5, 2]], { offer: { ...blocked, about, event: first + i } }));
      await expect(bar(page).getByRole("button")).toHaveCount(4);
      const fits = await bar(page).evaluate((e) =>
        [...e.querySelectorAll("*")].every((part) => {
          const [box, room] = [part.getBoundingClientRect(), e.getBoundingClientRect()];
          return box.right <= 320 && box.top >= room.top - 1 && box.bottom <= room.bottom + 1;
        }),
      );
      expect(fits, about).toBe(true);
      // Only a long name can be cut off.
      const title = bar(page).locator("strong");
      const cut = await title.evaluate((e) => e.scrollWidth > e.clientWidth);
      expect(cut, about).toBe(!(about === "opened" || about === "blocked"));
      await page.getByRole("button", { name: "Don’t react" }).click();
    }
  };
  await checkAll(0);
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Scores" }).click();
  await checkAll(10);
});

test("an offer from before the page opened is old news", async ({ page, home }) => {
  await hideTips(page);
  await open(page, home, table(blocked));
  await expect(bar(page)).toBeVisible();
  await page.waitForTimeout(300);
  await expect(bar(page).getByRole("button")).toHaveCount(8, { timeout: 1_000 });
});

for (const layout of ["lines", "pinwheel"] as const) {
  test(`every avatar stays inside its player's box in ${layout}`, async ({ page, home }) => {
    await hideTips(page);
    await chooseLayout(page, layout);
    const { send } = await open(page, home, table());
    for (const [width, height] of [[320, 568], [411, 850], [750, 688], [768, 1024], [1024, 698], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      for (const [count, first] of [[4, 0], [4, 4], [4, 8], [8, 0], [8, 4]]) {
        const avatars = names.slice(0, count).map((_, i) => AVATARS[first + i]);
        send(view(avatars.map((avatar, i) => player(names[i], { avatar })), [[5, 2]]));
        await expect(page.locator("main .face")).toHaveCount(count);
        const outside = await page.locator("main .face").evaluateAll((faces) =>
          faces.flatMap((face, i) => {
            const box = face.closest(".line, .plate")!.getBoundingClientRect();
            return [...face.querySelectorAll("path, circle, ellipse, rect")]
              .map((part) => part.getBoundingClientRect())
              .filter((part) => part.width > 0)
              .filter((part) =>
                Math.min(part.left - box.left, part.top - box.top, box.right - part.right, box.bottom - part.bottom) < 0)
              .map(() => i);
          }),
        );
        expect([...new Set(outside)].map((i) => avatars[i]), `${width}x${height}, ${count} players`).toEqual([]);
      }
    }
  });
}
