import { type Page, expect } from "@playwright/test";
import type { GameEvent, Tile } from "../../src/game/game";
import {
  chooseLayout, hideTips, longLine, myTurn, names, open, player, plays, test, tile, view,
} from "./pretend"; // prettier-ignore
import { Fingers, handOf, middle, under } from "./touch";

// The two layouts (docs/design/live-games.md §8), and everything you can do in the pinwheel.

const desktop = { width: 1280, height: 800 };
const tablet = { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true };

const fits = myTurn([[[8, 7], [0]], [[6, 2], [0, 1]], [[5, 1], []], [[4, 3], []]]);

const line = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const spots = (page: Page) => page.locator(".spot");
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
async function choose(page: Page, layout: string) {
  await button(page, "Menu").click();
  await button(page, layout).click();
}

test("big screens start with the pinwheel, and phones with lines", async ({ page, home }) => {
  await open(page, home, fits);
  for (const [width, height, layout] of [
    [1280, 800, "pinwheel"], [768, 1024, "pinwheel"], [600, 900, "pinwheel"], [900, 650, "pinwheel"],
    [599, 900, "lines"], [900, 599, "lines"], [390, 844, "lines"],
  ] as const) { // prettier-ignore
    await page.setViewportSize({ width, height });
    await expect(page.locator(".pinwheel"), `${width}x${height}`).toHaveCount(layout === "pinwheel" ? 1 : 0);
    await expect(page.locator(".line")).toHaveCount(layout === "lines" ? 4 : 0);
  }
});

test("switch layouts in the middle of a turn, and it's remembered", async ({ page, home }) => {
  await page.setViewportSize(desktop);
  const { sent } = await open(page, home, fits);
  await tile(page, "6-2").click();
  await expect(spots(page)).toHaveCount(2);
  await choose(page, "Lines");
  await expect(page.locator(".line")).toHaveCount(4);
  // The tile you picked is still picked.
  await expect(tile(page, "6-2")).toHaveAttribute("aria-pressed", "true");
  await expect(spots(page)).toHaveCount(2);
  await page.reload();
  await expect(page.locator(".line")).toHaveCount(4);
  await choose(page, "Pinwheel");
  await expect(page.locator(".pinwheel")).toBeVisible();
  await page.reload();
  await expect(page.locator(".pinwheel")).toBeVisible();
  await tile(page, "6-2").click();
  await button(page, "Play 6-2 on Reece’s line").click();
  await expect.poll(() => plays(sent)).toEqual([{ type: "play", tile: [6, 2], line: 1 }]);
});

/** The middle of each straight part of the path to a player's name, if it isn't under anything. */
const pathOf = (page: Page, seat: number) =>
  page.locator(`.road rect[data-line="${seat}"]`).evaluateAll((parts, seat) =>
    parts
      .map((part) => part.getBoundingClientRect())
      .map(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))
      .filter(({ x, y }) => document.elementFromPoint(x, y)?.matches(`path:has(~ [data-line="${seat}"])`)),
  seat);

test("tap anywhere on a line to play there: its name, its path, or its tiles", async ({ page, home }) => {
  await page.setViewportSize(desktop);
  const { sent, send } = await open(page, home, fits);
  const pick = () => tile(page, "6-2").click();
  const [path] = await pathOf(page, 1);
  const reece = line(page, "Reece’s line");
  const taps = [
    () => reece.locator(".plate").click(),
    () => page.mouse.click(path.x, path.y),
    () => reece.locator(".domino").first().click(),
  ];
  for (const [i, tap] of taps.entries()) {
    // Before you pick a tile, it does nothing.
    await tap();
    await pick();
    await expect(page.locator(".road.fits")).toHaveCount(2);
    await tap();
    await expect.poll(() => plays(sent).length).toBe(i + 1);
    expect(plays(sent)[i]).toEqual({ type: "play", tile: [6, 2], line: 1 });
    send(fits, { refused: null });
    // The answer leaves it picked.
    await pick();
    await expect(page.locator(".fits")).toHaveCount(0);
  }
  // Nor does the empty table, or a line where it doesn't fit.
  await pick();
  const { x, y } = (await page.locator("main").boundingBox())!;
  await page.mouse.click(x + 20, y + 20);
  await line(page, "Callie’s line").locator(".plate").click();
  await page.waitForTimeout(200);
  expect(plays(sent).length).toBe(3);
});

test("a name and its path have one outline around both", async ({ page, home }) => {
  await page.setViewportSize(desktop);
  await open(page, home, fits);
  await tile(page, "6-2").click();
  for (const seat of [0, 1, 2, 3]) {
    const [road, plate] = await page.evaluate((seat) => {
      const box = (e: Element) => e.getBoundingClientRect();
      const road = document.querySelector(`rect[data-line="${seat}"]`)!.parentElement!;
      const plate = document.querySelector(`.plate[data-line="${seat}"]`)!;
      const { borderWidth, outlineStyle, backgroundColor } = getComputedStyle(plate);
      const path = road.querySelector("path")!;
      // It's filled behind every corner of the name.
      const { left, right, top, bottom } = box(plate);
      const matrix = path.getScreenCTM()!.inverse();
      const filled = [[left + 6, top + 6], [right - 6, top + 6], [left + 6, bottom - 6], [right - 6, bottom - 6]]
        .every(([x, y]) => path.isPointInFill(new DOMPoint(x, y).matrixTransform(matrix)));
      return [filled, [borderWidth, outlineStyle, backgroundColor]];
    }, seat);
    expect(road).toBe(true);
    expect(plate).toEqual(["0px", "none", "rgba(0, 0, 0, 0)"]);
  }
  await expect(page.locator(".road.fits")).toHaveCount(2);
  // So do its tiles and where the next one goes, even past Reece's penny.
  const joined = await line(page, "Reece’s line").locator(".penny").evaluate((penny) => {
    const path = document.querySelector<SVGPathElement>('path:has(~ [data-line="1"])')!;
    const { x, y, width, height } = penny.getBoundingClientRect();
    return path.isPointInFill(new DOMPoint(x + width / 2, y + height / 2).matrixTransform(path.getScreenCTM()!.inverse()));
  });
  expect(joined).toBe(true);
});

test("what people say never covers the last tile on a line, which you may have to match", async ({ page, home }) => {
  await page.setViewportSize(desktop);
  await hideTips(page);
  const events = names.map((_, seat): GameEvent => ({ type: "playedElsewhere", seat, couldPlayOwn: true }));
  const { send } = await open(page, home, view(names.map((name) => player(name)), []));
  for (let more = 0; more < 8; more++) {
    const lines = names.map((_, i) => longLine.slice(0, 1 + ((i * 3 + more) % 8)));
    send(view(names.map((name, i) => player(name, { line: lines[i] })), [], { events }));
    await expect(page.locator(".saying")).toHaveCount(8);
    const covered = await page.evaluate(() => {
      const box = (e: Element) => e.getBoundingClientRect();
      const says = [...document.querySelectorAll(".saying")].map(box);
      return [...document.querySelectorAll("section")].filter((section) => {
        const last = box([...section.querySelectorAll(".domino")].at(-1)!);
        const across = (a: DOMRect) => Math.min(a.right, last.right) - Math.max(a.left, last.left);
        const down = (a: DOMRect) => Math.min(a.bottom, last.bottom) - Math.max(a.top, last.top);
        return says.some((each) => across(each) > 4 && down(each) > 4);
      }).map((section) => section.getAttribute("aria-label"));
    });
    expect(covered, `${more}`).toEqual([]);
  }
});

test("with 8 players on a small tablet, every tile shows, whether the reactions are open or not", async ({ page, home }) => {
  await hideTips(page);
  await page.setViewportSize({ width: 750, height: 688 });
  const everyone = names.map((name, i) => player(name, { line: longLine.slice(0, 1 + (i % 5)) }));
  await open(page, home, view(everyone, longLine.slice(0, 6)));
  await expect(page.locator(".pinwheel")).toBeVisible();
  const places = () => page.locator(".placed").evaluateAll((all) => all.map((e) => (e as HTMLElement).style.cssText));
  await expect(page.locator(".pinwheel .more")).toHaveCount(0);
  const short = await page.locator(".pinwheel .domino").first().evaluate((e) => e.clientWidth);
  expect(short).toBeGreaterThanOrEqual(20);
  const before = await places();
  await page.locator(".smiley").click();
  await expect(page.locator(".reactions")).toBeVisible();
  // It only gets a little smaller.
  expect(await places()).toEqual(before);
  await expect.poll(() => page.locator(".pinwheel").evaluate((e) => Number(getComputedStyle(e).scale))).toBeGreaterThan(0.85);
});

test("a tapped tile shows how it would lie wherever it fits, and the other lines are dim", async ({ page, home }) => {
  await page.setViewportSize(desktop);
  const { sent } = await open(page, home, fits);
  await tile(page, "6-2").click();
  await expect(line(page, "Your line").locator(".spot")).toHaveCount(1);
  await expect(line(page, "Reece’s line").locator(".spot")).toHaveCount(1);
  for (const [name, dim] of [["Your line", false], ["Reece’s line", false], ["Callie’s line", true]] as const) {
    if (dim) await expect(line(page, name)).toHaveClass(/dim/);
    else await expect(line(page, name)).not.toHaveClass(/dim/);
  }
  await button(page, "Play 6-2 on your line").click();
  await expect.poll(() => plays(sent)).toEqual([{ type: "play", tile: [6, 2], line: 0 }]);
});

test.describe("on a tablet", () => {
  test.use(tablet);

  test("drag a tile to where it fits to play it", async ({ page, home }) => {
    const { sent, send } = await open(page, home, fits);
    const fingers = await Fingers.on(page);
    const from = await middle(tile(page, "6-2"));
    // The spots light up once you're dragging.
    const above = { x: from.x, y: from.y - 80 };
    await fingers.down(from);
    await fingers.move(from, above);
    await expect(spots(page)).toHaveCount(2);
    const spot = await under(page, line(page, "Reece’s line").locator(".spot"));
    // Being near it is enough.
    await fingers.move(above, { x: spot.x - 30, y: spot.y - 30 });
    await expect(line(page, "Reece’s line")).toHaveClass(/under/);
    await fingers.up();
    await expect.poll(() => plays(sent)).toEqual([{ type: "play", tile: [6, 2], line: 1 }]);
    send(myTurn([[[8, 7], []]], { turn: 1 }), { refused: null });
    await expect(page.locator(".ghost")).toHaveCount(0);

    // So is letting go on the last tile, or on the player's name.
    for (const [i, target] of [".domino", ".plate"].entries()) {
      send(fits);
      const end = line(page, "Reece’s line").locator(target).last();
      await fingers.drag(await middle(tile(page, "6-2")), await under(page, end));
      await expect.poll(() => plays(sent).length).toBe(i + 2);
      expect(plays(sent)[i + 1]).toEqual({ type: "play", tile: [6, 2], line: 1 });
      send(myTurn([[[8, 7], []]], { turn: 1 }), { refused: null });
      await expect(page.locator(".ghost")).toHaveCount(0);
    }
  });

  test("a tile dropped anywhere on a line goes to that line, not to the one beside it", async ({ page, home }) => {
    const everyone = names.map((name, i) => player(name, { line: longLine.slice(0, 2 + (i % 3)) }));
    const crowded = view(everyone, [], { turn: 0, hand: [{ tile: [6, 2], lines: [0] }] });
    const { sent, send } = await open(page, home, crowded);
    const fingers = await Fingers.on(page);
    await expect(page.locator(".pinwheel")).toBeVisible();
    for (const [seat, name] of names.entries()) {
      const region = line(page, seat ? `${name}’s line` : "Your line");
      for (const domino of await region.locator(".domino").all()) {
        const before = plays(sent).length;
        await fingers.drag(await middle(tile(page, "6-2")), await under(page, domino));
        await expect.poll(() => plays(sent).length).toBe(before + 1);
        expect(plays(sent).at(-1).line, name).toBe(seat);
        send(crowded, { refused: null });
        await expect(page.locator(".ghost")).toHaveCount(0);
      }
      // Or on its path
      for (const point of await pathOf(page, seat)) {
        const before = plays(sent).length;
        const { height } = (await tile(page, "6-2").boundingBox())!;
        await fingers.drag(await middle(tile(page, "6-2")), { x: point.x, y: point.y + height / 2 });
        await expect.poll(() => plays(sent).length).toBe(before + 1);
        expect(plays(sent).at(-1).line, `${name}’s path`).toBe(seat);
        send(crowded, { refused: null });
        await expect(page.locator(".ghost")).toHaveCount(0);
      }
    }
  });

  test("a tile that doesn't fit goes back, and the message says why", async ({ page, home }) => {
    const { sent, send } = await open(page, home, fits);
    const fingers = await Fingers.on(page);
    for (const [i, target] of [".domino", ".plate"].entries()) {
      const end = line(page, "Callie’s line").locator(target).last();
      await fingers.drag(await middle(tile(page, "5-1")), await under(page, end));
      await expect.poll(() => plays(sent).length).toBe(i + 1);
      expect(plays(sent)[i]).toEqual({ type: "play", tile: [5, 1], line: 2 });
      send(fits, { refused: "That tile doesn't fit there" });
      await expect(page.getByRole("alert")).toContainText("doesn't fit there");
      await expect(page.locator(".ghost")).toHaveCount(0);
      expect(await handOf(page)).toEqual(["8-7", "6-2", "5-1", "4-3"]);
    }
    // Between the lines, nothing happens.
    const { x, y } = (await page.locator("main").boundingBox())!;
    await fingers.drag(await middle(tile(page, "5-1")), { x: x + 30, y: y + 90 });
    await expect(page.locator(".ghost")).toHaveCount(0);
    expect(plays(sent).length).toBe(2);
  });

  test("the starting double goes in the empty place in the middle", async ({ page, home }) => {
    const players = names.slice(0, 4).map((name) => player(name, { line: [] }));
    const hand = [{ tile: [9, 9] as Tile, lines: [0, 1, 2, 3] }, { tile: [6, 2] as Tile, lines: [] }];
    const { sent, send } = await open(page, home, view(players, [], { turn: 0, startingDouble: null, hand }));
    await expect(page.getByRole("img", { name: "Waiting for the starting double" })).toHaveCount(1);
    await tile(page, "9-9").tap();
    await expect(spots(page)).toHaveCount(1);
    await button(page, "Start the round here").tap();
    await expect.poll(() => plays(sent)).toEqual([{ type: "play", tile: [9, 9], line: 0 }]);
    send(view(players, [], { turn: 0, startingDouble: null, hand }), { refused: null });

    const fingers = await Fingers.on(page);
    await fingers.drag(await middle(tile(page, "9-9")), await under(page, page.locator("[data-line]").first()));
    await expect.poll(() => plays(sent).length).toBe(2);
    send(view(players, [[6, 2]], { events: [{ type: "started", seat: 0, tile: [9, 9] }] }), { refused: null });
    await expect(page.getByRole("img", { name: "9-9" })).toHaveCount(1);
    await expect(page.locator(".empty-start")).toHaveCount(0);
  });
});

test("a tap on the hidden tiles shows the whole line, until you tap anywhere", async ({ page, home }) => {
  await hideTips(page);
  await page.setViewportSize(desktop);
  const players = names.map((name) => player(name, { line: longLine }));
  const { drop } = await open(page, home, view(players, [[5, 2]]));
  const whole = page.getByRole("dialog", { name: "Callie’s line" });
  for (const close of [
    () => page.mouse.click(5, 300),
    () => page.keyboard.press("Escape"),
    () => whole.locator(".domino").nth(3).click(),
  ]) {
    await line(page, "Callie’s line").getByRole("button", { name: /^Show \d+ more tiles$/ }).click();
    await expect(whole.locator(".domino")).toHaveCount(longLine.length + 1);
    const [first] = await whole.locator(".domino").evaluateAll((all) => all.map((e) => e.clientWidth));
    expect(first).toBeGreaterThanOrEqual(30);
    await close();
    await expect(whole).toHaveCount(0);
  }
  // Even when the table can't be tapped
  await line(page, "Callie’s line").getByRole("button", { name: /^Show/ }).click();
  await page.routeWebSocket(/api\/games/, () => {});
  drop();
  await expect(page.locator("main")).toHaveClass("away");
  await whole.locator(".domino").first().click();
  await expect(whole).toHaveCount(0);
});

for (const [width, height, count] of [[1280, 800, 8], [768, 1024, 8], [768, 1024, 4], [390, 844, 4]]) {
  test(`nothing covers a button at ${width}x${height} with ${count} players`, async ({ page, home }) => {
    await hideTips(page);
    await chooseLayout(page, "pinwheel");
    await page.setViewportSize({ width, height });
    const players = names.slice(0, count).map((name, i) => {
      const more = i === 1 ? { offline: true, canCover: true } : { canCallOut: i > 0 };
      return player(name, { line: longLine, tiles: 1, ...more });
    });
    const talking = names.slice(1, count).map((_, i): GameEvent => ({ type: "cameBack", seat: i + 1 }));
    const { send, sent } = await open(page, home, view(players, [[5, 2]]));
    send(view(players, [[5, 2]], { events: talking }));
    await expect(page.getByText("Back on a new device")).toHaveCount(count - 1);
    const buttons = page.locator("main button");
    const covered = await buttons.evaluateAll((all) =>
      all
        .filter((each) => {
          const { left, top, width, height } = each.getBoundingClientRect();
          return !each.contains(document.elementFromPoint(left + width / 2, top + height / 2));
        })
        .map((each) => each.getAttribute("aria-label") ?? each.textContent),
    );
    expect(covered).toEqual([]);
    await button(page, "Let the computer play").click();
    await expect.poll(() => sent.at(-1)).toBe('{"type":"letComputerPlay","seat":1}');
    send(view(players, [[5, 2]], { events: talking }), { refused: null });
    await button(page, "Call out Callie").click();
    await expect.poll(() => sent.at(-1)).toBe('{"type":"callOut","seat":2}');
  });
}

test("on a tablet held sideways, a full hand and a tip leave the pinwheel big enough", async ({ page, home }) => {
  await page.setViewportSize({ width: 1024, height: 698 });
  const hand = [...longLine, ...longLine.map(([a, b]): Tile => [b, a])].slice(0, 13);
  await open(page, home, view(names.slice(0, 4).map((name) => player(name)), hand));
  const scale = () => page.locator(".pinwheel").evaluate((e) => Number(getComputedStyle(e).scale));
  for (const [width, height] of [[1024, 698], [1024, 768], [1080, 740], [1133, 674], [1180, 750], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator(".tip")).toBeVisible();
    await expect.poll(scale, `${width}x${height}`).toBeGreaterThan(0.68);
  }
});

test("if there isn't room for the pinwheel, you get lines", async ({ page, home }) => {
  await hideTips(page);
  const eight = view(names.map((name) => player(name)), [[5, 2]]);
  // It would fit here, but the tiles would be tiny, so you have to ask for it.
  await page.setViewportSize({ width: 1366, height: 650 });
  await open(page, home, eight);
  await expect(page.locator(".line")).toHaveCount(8);
  await choose(page, "Pinwheel");
  await expect(page.locator(".pinwheel")).toBeVisible();
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.locator(".line")).toHaveCount(8);
  // Then the menu doesn't offer it.
  await button(page, "Menu").click();
  await expect(button(page, "Scores")).toBeVisible();
  await expect(button(page, "Pinwheel")).toHaveCount(0);
  await expect(button(page, "Lines")).toHaveCount(0);
});

const hand = (count: number) =>
  Array.from({ length: count }, (_, i): Tile => [9 - Math.floor(i / 5), i % 5]);

test("the pinwheel is planned for exactly the room there is", async ({ page, home }) => {
  await hideTips(page);
  await chooseLayout(page, "pinwheel");
  await open(page, home, fits);
  for (const [width, height] of [
    [360, 740], [390, 844], [600, 900], [664, 390], [768, 1024], [900, 700], [1280, 800], [1920, 1080],
  ]) { // prettier-ignore
    await page.setViewportSize({ width, height });
    const { send } = await open(page, home, view(names.slice(0, 4).map((name) => player(name)), hand(9)));
    send(view(names.slice(0, 4).map((name) => player(name)), hand(9)));
    const spare = () =>
      page.evaluate(() => {
        const pinwheel = document.querySelector<HTMLElement>(".pinwheel")!;
        return document.querySelector("main")!.clientHeight - pinwheel.offsetHeight;
      });
    // It leaves 8 pixels on every side.
    await expect.poll(async () => Math.abs((await spare()) - 16), `${width}x${height}`).toBeLessThan(2);
  }
});

for (const [width, height] of [[1280, 800], [1366, 768], [1440, 789]]) {
  for (const count of [7, 8]) {
    test(`tiles keep their places all round at ${width}x${height} with ${count} players`, async ({ page, home }) => {
      await page.setViewportSize({ width, height });
      const players = names.slice(0, count).map((name) => player(name));
      const waiting = view(players, hand(6));
      const { send } = await open(page, home, waiting);
      const places = () =>
        page.locator(".pinwheel :is(.placed, .plate)").evaluateAll((all) =>
          all.map((each) => [(each as HTMLElement).offsetLeft, (each as HTMLElement).offsetTop]),
        );
      const areInView = () =>
        page.locator("main").evaluate((main) => {
          const { top, bottom } = main.getBoundingClientRect();
          return [...main.querySelectorAll(".pinwheel :is(.domino, .plate)")].every((each) => {
            const box = each.getBoundingClientRect();
            return box.top >= top && box.bottom <= bottom;
          });
        });
      await expect(page.locator(".tip")).toBeVisible();
      const before = await places();
      expect(before.length).toBeGreaterThan(count);
      expect(await areInView()).toBe(true);
      await button(page, "Close this tip").click();
      await expect(page.locator(".tip")).toHaveCount(0);
      expect(await places()).toEqual(before);

      // In the middle of a drag, your hand needs a second row.
      const { x, y } = await middle(tile(page, "9-4"));
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y - 250, { steps: 4 });
      await expect(page.locator(".ghost")).toBeVisible();
      send(view(players, hand(17)));
      await expect(page.locator(".hand button")).toHaveCount(17);
      expect(await places()).toEqual(before);
      await expect.poll(areInView).toBe(true);
      await page.keyboard.press("Escape");
      await page.mouse.up();
    });
  }
}

for (const [width, height] of [[390, 844], [1280, 800]]) {
  test(`every plate holds what's on it at ${width} wide`, async ({ page, home }) => {
    await hideTips(page);
    await chooseLayout(page, "pinwheel");
    await page.setViewportSize({ width, height });
    const computer = { computer: true, personality: "forgetful" } as const;
    const players = names.map((name, i) => ({
      ...player(name, i % 2 ? { ...computer, tiles: 28 } : { offline: i > 0, tiles: 9 + i }),
      name: i % 2 ? `Computer ${i}` : name,
    }));
    await open(page, home, view(players, [[5, 2]]));
    await expect(page.locator(".plate")).toHaveCount(8);
    const wrong = await page.locator(".plate").evaluateAll((plates) =>
      plates.flatMap((plate) => {
        const room = plate.getBoundingClientRect();
        return [...plate.querySelectorAll(".face, strong, b, .computer-mark, .offline")]
          .filter((part) => {
            const { left, top, right, bottom } = part.getBoundingClientRect();
            const isOut = left < room.left || top < room.top - 1 || right > room.right || bottom > room.bottom;
            return (right > left && isOut) || part.scrollWidth > part.clientWidth;
          })
          .map((part) => `${part.tagName} of ${plate.textContent}`);
      }),
    );
    expect(wrong).toEqual([]);
  });
}

/** How many pennies and places to play have a button or something someone says over them. */
const countCovered = (page: Page) =>
  page.locator(".said > *").evaluateAll((all) => {
    const important = [...document.querySelectorAll(".pinwheel :is(.penny, .spot span)")];
    return important.filter((each) => {
      const a = each.getBoundingClientRect();
      return all.some((said) => {
        const b = said.getBoundingClientRect();
        const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        return across > 2 && down > 2;
      });
    }).length;
  });

test("nothing covers the place where a double goes, which is wider", async ({ page, home }) => {
  await hideTips(page);
  await page.setViewportSize({ width: 768, height: 1024 });
  const lines: Tile[][] = [
    [[9, 4], [4, 4], [4, 1], [1, 7], [7, 4], [4, 3], [3, 1], [1, 2]],
    [[9, 2], [2, 3], [3, 9], [9, 8], [8, 8], [8, 2], [2, 7], [7, 8]],
    [[9, 7], [7, 7], [7, 0], [0, 8], [8, 4], [4, 0], [0, 0], [0, 3]],
    [[9, 6], [6, 1], [1, 1], [1, 8], [8, 3], [3, 6], [6, 7], [7, 5]],
  ]; // prettier-ignore
  const players = lines.map((line, i) => player(names[i], { line, penny: i === 3, canCallOut: i > 0 }));
  const talking = names.slice(0, 4).map((_, seat): GameEvent => ({ type: "cameBack", seat }));
  const turn = { turn: 0, hand: [{ tile: [8, 8] as Tile, lines: [1, 3] }] };
  const { send } = await open(page, home, view(players, [], turn));
  send(view(players, [], { ...turn, events: talking }));
  await expect(page.locator(".saying")).toHaveCount(4);
  await tile(page, "8-8").click();
  await expect(spots(page)).toHaveCount(2);
  expect(await countCovered(page)).toBe(0);
});

for (const [width, height] of [[1280, 800], [768, 1024]]) {
  test(`pennies and places to play are never covered at ${width}x${height}`, async ({ page, home }) => {
    await hideTips(page);
    await chooseLayout(page, "pinwheel");
    await page.setViewportSize({ width, height });
    const { send } = await open(page, home, fits);
    for (const count of [4, 7]) {
      const talking = [2, 3].map((seat): GameEvent => ({ type: "cameBack", seat }));
      for (let length = 1; length <= 8; length++) {
        const players = names.slice(0, count).map((name, i) => {
          const line = longLine.slice(0, length + (i % 3));
          return player(name, { line, penny: i % 2 > 0, canCallOut: i % 3 === 1 });
        });
        for (const picked of [null, "7-7", "8-7"]) {
          const fitting = [0, 2, 3].map((line) => line % count);
          const tiles = ([[7, 7], [8, 7]] as Tile[]).map((tile) => ({ tile, lines: fitting }));
          // A round of its own, so that everything people say is news.
          const round = length * 10 + count;
          send(view(players, [], { turn: 0, round, hand: tiles, events: [] }));
          send(view(players, [], { turn: 0, round, hand: tiles, events: talking }));
          await expect(page.locator(".saying")).toHaveCount(2);
          if (picked) await tile(page, picked).click();
          expect(await countCovered(page), `${count} players, ${length} tiles, ${picked}`).toBe(0);
          if (picked) await tile(page, picked).click();
        }
      }
    }
  });
}

for (const layout of ["pinwheel", "lines"] as const) {
  test(`a tile lands when it's played in ${layout}, and nothing moves when the page opens`, async ({ page, home }) => {
    await chooseLayout(page, layout);
    const before = names.slice(0, 4).map((name) => player(name));
    const played: GameEvent = { type: "played", seat: 1, tile: [2, 5], line: 1 };
    const after = before.with(1, player("Reece", { line: [[9, 6], [6, 2], [2, 5]], tiles: 4 }));
    // How many tiles on the lines are moving
    const landing = () =>
      page.locator("main").evaluate((main) =>
        main.getAnimations({ subtree: true }).filter(({ effect }) => {
          const keyframes = (effect as KeyframeEffect).getKeyframes();
          return keyframes.some((each) => String(each.transform).includes("scale"));
        }).length,
      );
    const { send } = await open(page, home, view(before, [[5, 2]]));
    await expect(line(page, "Reece’s line").locator(".domino").last()).toBeVisible();
    expect(await landing()).toBe(0);
    send(view(after, [[5, 2]], { events: [played], turn: 2 }));
    await expect.poll(landing, { intervals: [10] }).toBe(1);
    await expect.poll(landing).toBe(0);
    await page.reload();
    await expect(line(page, "Reece’s line").locator(".domino").last()).toBeVisible();
    expect(await landing()).toBe(0);

    await page.emulateMedia({ reducedMotion: "reduce" });
    send(view(before, [[5, 2]]));
    await expect(line(page, "Reece’s line").getByRole("img", { name: "5-2" })).toHaveCount(0);
    send(view(after, [[5, 2]], { events: [played], turn: 2 }));
    await expect(line(page, "Reece’s line").getByRole("img", { name: "5-2" })).toBeVisible();
    expect(await landing()).toBe(0);
  });
}
