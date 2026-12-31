import { type Page, expect } from "@playwright/test";
import type { Screen, SeatInfo, Theme } from "../../src/server/messages";
import { names, open, player, test, view } from "./pretend";

// The two themes (docs/design/themes.md §3).

const seats = ["Ari", "Reece"].map((name): SeatInfo => {
  const { avatar, host } = player(name);
  return { name, avatar, host, computer: false, personality: null, offline: false };
});
const room = (theme: Theme, seat = 0): Screen => ({ type: "waitingRoom", theme, seat, seats, length: "quick" });
const door = (theme: Theme): Screen => ({ type: "join", theme, started: false, seats, waitingAs: null });
const players = names.slice(0, 4).map((name) => player(name));
const table = (theme: Theme, more = {}) => ({ ...view(players, [[5, 2]], more), theme });
const roundOver = { turn: null, result: { winners: [1], points: [5, 0, 7, 9] }, nextDouble: 8 };
const gameOver = { ...roundOver, nextDouble: null, winners: [1] };

const themeOf = (page: Page) => page.locator("html").getAttribute("data-theme");
const scenes = { christmas: ".sc-dog", july: ".sc-pier" };
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

for (const theme of ["christmas", "july"] as const) {
  for (const [width, height] of [[320, 568], [1280, 800]]) {
    test(`every screen is in the ${theme} theme at ${width} wide`, async ({ page, home }) => {
      await page.setViewportSize({ width, height });
      const { send } = await open(page, home, door(theme));
      const check = async (scene: string) => {
        await expect(page.locator(scene).first()).toBeVisible();
        expect(await themeOf(page)).toBe(theme);
        const [bar, color] = await page.evaluate(() => [
          document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content,
          getComputedStyle(document.documentElement).getPropertyValue("--bar"),
        ]);
        expect(bar).toBe(color);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      };
      await check(scenes[theme]);
      send(room(theme));
      await expect(button(page, "Start game")).toBeVisible();
      await check(scenes[theme]);
      send(table(theme));
      await check(`.sc-top.sc-${theme}`);
      await button(page, "Menu").click();
      await button(page, "Scores").click();
      await check(scenes[theme]);
      send(table(theme, roundOver));
      await button(page, "See scores").click();
      await check(scenes[theme]);
      send(table(theme, { ...gameOver, round: 3 }));
      await button(page, "See scores").click();
      await check(scenes[theme]);
      // Nobody has a theme here, so it's still the last one you played.
      send({ type: "noGame", oldVersion: false });
      await expect(page.getByText("No game here")).toBeVisible();
      await check(scenes[theme]);
    });
  }

  test(`text is easy to read on every color of the ${theme} theme`, async ({ page, home }) => {
    await open(page, home, room(theme));
    const contrasts = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement("i"));
      const light = (variable: string) => {
        probe.style.color = `var(${variable})`;
        const parts = getComputedStyle(probe).color.match(/[\d.]+/g)!.map((part) => +part / 255);
        const [r, g, b] = parts.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const pairs = [
        ["--on-table", "--table"],
        ...["--row-1", "--row-2", "--row-3", "--mine", "--go", "--walking", "--tile"].map((on) => ["--ink", on]),
        ...["--hand", "--bar"].map((on) => ["--tile", on]),
        ["--mine", "--hand"],
      ];
      return pairs.map(([text, on]) => {
        const [a, b] = [light(text), light(on)];
        return { text, on, contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
      });
    });
    expect(contrasts.filter(({ contrast }) => contrast < 4.5)).toEqual([]);
  });
}

test("the host picks the theme, and everyone else sees which it is", async ({ page, home }) => {
  const { send, sent } = await open(page, home, room("christmas"));
  await expect(button(page, "Christmas")).toHaveAttribute("aria-pressed", "true");
  await button(page, "4th of July").click();
  await expect.poll(() => sent.at(-1)).toBe('{"type":"setTheme","theme":"july"}');
  send(room("july"));
  await expect(button(page, "4th of July")).toHaveAttribute("aria-pressed", "true");
  expect(await themeOf(page)).toBe("july");
  send(room("christmas", 1));
  await expect(page.getByRole("status").getByText("Christmas")).toBeVisible();
  await expect(button(page, "Christmas")).toHaveCount(0);
  expect(await themeOf(page)).toBe("christmas");
});

test("the home page and your next game have the theme you last sat down in", async ({ page, home }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 20));
  const { send } = await open(page, home, door("july"));
  await expect(page.locator(scenes.july)).toBeVisible();
  // You've only looked in.
  await page.goto(home.href);
  await expect(page.locator(scenes.christmas)).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel("Your name")).toBeVisible();
  send(room("july", 1));
  await expect(page.getByText("Waiting for Ari")).toBeVisible();
  await page.goto(home.href);
  await expect(page.locator(scenes.july)).toBeVisible();
  expect(await themeOf(page)).toBe("july");

  const bodies: (string | null)[] = [];
  await page.route(/api\/(one-tap-)?games$/, (route) => {
    bodies.push(new URLSearchParams(route.request().postData()!).get("theme"));
    return route.abort();
  });
  await button(page, "Create a game").click();
  await expect(page.getByRole("alert")).toContainText("Couldn’t connect");
  await button(page, "Quick game").click();
  await expect.poll(() => bodies).toEqual(["july", "july"]);
});

test("the first time, it's the theme of whichever holiday is closer", async ({ page, home }) => {
  const dates = [
    [new Date(2026, 11, 24), "christmas"],
    [new Date(2027, 0, 2), "christmas"],
    [new Date(2027, 2, 20), "christmas"],
    [new Date(2027, 3, 10), "july"],
    [new Date(2027, 6, 5), "july"],
    [new Date(2027, 8, 20), "july"],
    [new Date(2027, 9, 10), "christmas"],
  ] as const;
  for (const [today, theme] of dates) {
    await page.clock.setFixedTime(today);
    await page.goto(home.href);
    await expect(page.locator(scenes[theme])).toBeVisible();
    expect(await themeOf(page), today.toDateString()).toBe(theme);
  }
});

for (const theme of ["christmas", "july"] as const) {
  test(`the final scores are celebrated once in the ${theme} theme`, async ({ page, home }) => {
    await open(page, home, table(theme, gameOver));
    await button(page, "See scores").click();
    await expect(page.locator(".sc-celebration")).toBeVisible();
    // It covers the page, but you can tap right through it.
    await button(page, "Play again").click({ timeout: 1_000 });
    const over = () =>
      document.getAnimations().every((each) => {
        const { target } = each.effect as KeyframeEffect;
        return !target!.closest(".sc-celebration") || each.playState === "finished";
      });
    await expect.poll(() => page.evaluate(over), { timeout: 12_000 }).toBe(true);
  });
}

test("with the reduced motion setting on, nothing moves, and nothing covers the scores", async ({ page, home }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const theme of ["christmas", "july"] as const) {
    await open(page, home, table(theme, gameOver));
    await button(page, "See scores").click();
    await expect(page.getByText("Final scores")).toBeVisible();
    await expect(page.locator(".sc-celebration")).toBeHidden();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  }
});
