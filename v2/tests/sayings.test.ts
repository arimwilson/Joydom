import { expect, test } from "vitest";
import type { GameEvent } from "../src/game/game";
import { viewFor } from "../src/game/view";
import { lastPlayed, sayingsOf } from "../src/client/sayings";
import { table } from "./helpers";

// What each player's line says, and when it goes away (§8). Ari, Reece, and Ana are playing.

const played = (seat: number, line = seat): GameEvent => ({ type: "played", seat, tile: [9, 1], line });

function said(events: GameEvent[]) {
  const view = viewFor(table({ hands: [[[1, 0]], [[2, 0]], [[3, 0]]] }), 0);
  return sayingsOf({ ...view, events });
}

test("what each event says, and on whose line", () => {
  const cases: [GameEvent, (string | null)[]][] = [
    [{ type: "playedElsewhere", seat: 0, couldPlayOwn: true }, ["Could play on my own", null, null]],
    [{ type: "playedElsewhere", seat: 1, couldPlayOwn: false }, [null, "Can’t play on my own", null]],
    [{ type: "couldNotFollow", seat: 1 }, [null, "Can’t follow", null]],
    [{ type: "couldNotPlay", seat: 2 }, [null, null, "Drew, can’t play"]],
    [{ type: "passed", seat: 0 }, ["Passed", null, null]],
    [{ type: "tookBack", seat: 0 }, ["Took it back", null, null]],
    [{ type: "saidWalking", seat: 1 }, [null, "Walking!", null]],
    [{ type: "calledOut", seat: 1, by: 0, right: true, drew: 2 }, [null, "Caught! Drew two", null]],
    [{ type: "calledOut", seat: 1, by: 0, right: true, drew: 1 }, [null, "Caught! Drew one", null]],
    [{ type: "calledOut", seat: 1, by: 0, right: true, drew: 0 }, [null, "Caught! No bones left", null]],
    [{ type: "calledOut", seat: 1, by: 0, right: false, drew: 0 }, ["Reece isn’t walking", null, null]],
    [{ type: "cameBack", seat: 2 }, [null, null, "Back on a new device"]],
    [{ type: "tookOver", seat: 2, from: "Computer 1" }, [null, null, "Took over for Computer 1"]],
    [{ type: "computerPlaying", seat: 2 }, [null, null, "Computer playing"]],
    // Nobody holds a double to start with, so everyone draws.
    [{ type: "drew", seat: 0 }, [null, null, null]],
    [played(0), [null, null, null]],
  ];
  for (const [event, lines] of cases) expect(said([event])).toEqual(lines);
});

test("you aren't walking, and other people see your name instead", () => {
  const view = viewFor(table({ hands: [[[1, 0]], [[2, 0]]] }), 0);
  view.players[0].name = "You";
  const events: GameEvent[] = [{ type: "calledOut", seat: 0, by: 1, right: false, drew: 0 }];
  expect(sayingsOf({ ...view, events })).toEqual([null, "You aren’t walking"]);
});

test("it stays until that player moves again, whatever anyone else does", () => {
  const passed: GameEvent = { type: "passed", seat: 0 };
  expect(said([passed])[0]).toBe("Passed");
  expect(said([passed, played(1), { type: "saidWalking", seat: 1 }, played(2)])).toEqual(["Passed", "Walking!", null]);
  expect(said([passed, played(1), played(2), played(0)])[0]).toBe(null);
  expect(said([{ type: "tookBack", seat: 0 }, played(0)])[0]).toBe(null);
  // Drawing is a move, too.
  expect(said([passed, { type: "drew", seat: 0 }])[0]).toBe(null);
});

test("the last tile played is outlined, and after a take-back, the one before it", () => {
  expect(lastPlayed([])).toBe(null);
  expect(lastPlayed([played(0), played(1, 2)])).toBe(2);
  expect(lastPlayed([played(0), played(1, 2), { type: "tookBack", seat: 1 }])).toBe(0);
  expect(lastPlayed([played(0), { type: "tookBack", seat: 0 }])).toBe(null);
});
