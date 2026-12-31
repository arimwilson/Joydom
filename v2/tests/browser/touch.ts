import type { CDPSession, Locator, Page } from "@playwright/test";

export type Point = { x: number; y: number };
export async function middle(target: Locator): Promise<Point> {
  const { x, y, width, height } = (await target.boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
}

/** One finger or more on a real touchscreen, as the browser sees them. */
export class Fingers {
  private constructor(private session: CDPSession) {}
  static on = async (page: Page) => new Fingers(await page.context().newCDPSession(page));
  private touch = (type: string, points: Point[]) =>
    this.session.send("Input.dispatchTouchEvent", {
      type: type as "touchStart",
      touchPoints: points.map((point, id) => ({ ...point, id })),
    });
  down = (...points: Point[]) => this.touch("touchStart", points);
  up = () => this.touch("touchEnd", []);
  interrupt = () => this.touch("touchCancel", []);
  async move(from: Point, to: Point, others: Point[] = []) {
    for (let step = 1; step <= 8; step++) {
      const at = (a: number, b: number) => a + ((b - a) * step) / 8;
      await this.touch("touchMove", [{ x: at(from.x, to.x), y: at(from.y, to.y) }, ...others]);
    }
  }
  async drag(from: Point, to: Point) {
    await this.down(from);
    await this.move(from, to);
    await this.up();
  }
}

/** Where to put a finger to drop a tile on something. It floats half its height above the finger. */
export async function under(page: Page, target: Locator): Promise<Point> {
  const { height } = (await page.locator(".hand button").first().boundingBox())!;
  const { x, y } = await middle(target);
  return { x, y: y + height / 2 };
}

/** The tiles in your hand, in order, such as "9-7". */
export const handOf = (page: Page) =>
  page
    .locator(".hand button")
    .evaluateAll((tiles) =>
      tiles
        .toSorted((a, b) => Number(getComputedStyle(a).order) - Number(getComputedStyle(b).order))
        .map((tile) => tile.getAttribute("aria-label")!.slice(0, 3)),
    );
