import { expect, test } from "vitest";
import { stormFor } from "../src/client/Reactions";

// How big a storm is (docs/design/reactions.md §4)

const drop = { left: 0, size: 0, wait: 0, turn: 0 };
const seen = (seats: number[], drops = 0) =>
  seats.map((seat, i) => ({ seat, storm: Array(i === 0 ? drops : 0).fill(drop) }));

test("it takes two people and three reactions, and more people make it bigger", () => {
  expect(stormFor(seen([]), 0).length).toBe(0);
  expect(stormFor(seen([1]), 0).length).toBe(0);
  expect(stormFor(seen([0, 0, 0, 0]), 0).length).toBe(0);
  expect(stormFor(seen([1, 1]), 0).length).toBe(6);
  expect(stormFor(seen([1, 2]), 0).length).toBe(9);
  expect(stormFor(seen([1, 2, 3, 4, 5, 6, 7]), 0).length).toBe(24);
});

test("there are never more than 60 at once", () => {
  expect(stormFor(seen([1, 2, 3], 55), 0).length).toBe(5);
  expect(stormFor(seen([1, 2, 3], 60), 0).length).toBe(0);
});
