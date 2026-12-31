import { expect } from "vitest";
import type { View } from "../src/game/view";
import type {
  JoinScreen,
  Message,
  Reacted,
  Update,
  WaitingRoomScreen,
} from "../src/server/messages";
import { id, tilesIn } from "./helpers";

/** Every key given out so far, and what nobody but its owner may be sent. */
const allKeys = new Set<string>();

/** One browser, connected to a live game. It keeps and checks every message it gets. */
export class Player {
  key: string | null;
  updates: Update[] = [];
  reactions: Reacted[] = [];
  closed = false;
  private socket!: WebSocket;
  private pinging?: ReturnType<typeof setInterval>;
  private wake = () => {};

  constructor(
    private url: URL,
    readonly code: string,
    readonly label: string,
    key: string | null = null,
  ) {
    this.key = key;
  }

  /** Connects, says hello, and waits for the first screen. */
  async connect(): Promise<this> {
    const url = new URL(`/api/games/${this.code}`, this.url);
    url.protocol = "ws:";
    const socket = (this.socket = new WebSocket(url));
    this.closed = false;
    socket.onmessage = ({ data }) => {
      if (data !== "pong") this.receive(data);
    };
    socket.onclose = () => {
      if (socket !== this.socket) return;
      this.closed = true;
      clearInterval(this.pinging);
      this.wake();
    };
    await new Promise((resolve) => (socket.onopen = resolve));
    const before = this.updates.length;
    this.send({ type: "hello", key: this.key });
    this.pinging = setInterval(() => this.sendRaw("ping"), 50);
    await this.until(() => this.updates.length > before);
    return this;
  }

  private receive(data: string) {
    const message: Update | Reacted = JSON.parse(data);
    if ("reaction" in message) {
      expect(Object.keys(message).sort()).toEqual(["reaction", "seat"]);
      this.reactions.push(message);
      return this.wake();
    }
    const update = message;
    this.updates.push(update);
    this.key = update.key ?? this.key;
    if (this.key) allKeys.add(this.key);
    const leaked = [...allKeys].filter((key) => key !== this.key && data.includes(key));
    if (leaked.length > 0) throw new Error(`${this.label} was sent someone else's key`);
    checkNothingHidden(update);
    this.wake();
  }

  send(message: Message) {
    this.sendRaw(JSON.stringify(message));
  }

  sendRaw(data: string) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(data);
  }

  /** Sends something, and returns why it was refused, or null if it was allowed. */
  async tries(message: Message): Promise<string | null> {
    const before = this.updates.length;
    const answer = () => this.updates.slice(before).find(({ refused }) => refused !== undefined);
    this.send(message);
    await this.until(answer);
    return answer()!.refused!;
  }

  /** Sends something that has to be allowed. */
  async does(message: Message) {
    const refused = await this.tries(message);
    if (refused !== null) throw new Error(`${this.label} ${message.type}: ${refused}`);
  }

  /** Sends something that has to be refused, and returns the reason. */
  async refusal(message: Message): Promise<string> {
    const refused = await this.tries(message);
    if (refused === null) throw new Error(`${this.label} was allowed to ${message.type}`);
    return refused;
  }

  /** Waits until something is true of what this player has been sent. */
  async until(ready: () => unknown, wait = 5_000) {
    const deadline = Date.now() + wait;
    while (!ready()) {
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(`${this.label} waited too long for ${ready}`);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.wake = () => (clearTimeout(timer), resolve());
      });
    }
  }

  /** Closes the browser. */
  close() {
    clearInterval(this.pinging);
    this.socket.close();
  }

  /** Stops saying "still here", without closing, as a locked phone does. */
  goSilent() {
    clearInterval(this.pinging);
  }

  get screen() {
    return this.updates.at(-1)!.screen;
  }

  get view(): View {
    if (this.screen.type !== "table") throw new Error(`${this.label} sees ${this.screen.type}`);
    return this.screen.view;
  }

  get room(): WaitingRoomScreen {
    if (this.screen.type !== "waitingRoom") throw new Error(`${this.label} sees ${this.screen.type}`);
    return this.screen;
  }

  get door(): JoinScreen {
    if (this.screen.type !== "join") throw new Error(`${this.label} sees ${this.screen.type}`);
    return this.screen;
  }

  get atTable() {
    return this.screen.type === "table";
  }

  get myTurn() {
    return this.atTable && this.view.turn === this.view.seat;
  }
}

/**
 * Every tile sent to anyone is in their own hand, on a line, or in an event about a played tile.
 * Once the round is over, it can also be one that someone was left holding.
 */
function checkNothingHidden(update: Update) {
  const { screen } = update;
  if (screen.type !== "table") {
    expect(tilesIn(update), "Only people with a seat get tiles").toEqual([]);
    expect(JSON.stringify(update)).not.toMatch(/"(hand|line|bones|events|view|game)"/);
    return;
  }
  const { view } = screen;
  const known = new Set(
    [
      ...view.hand.map(({ tile }) => tile),
      ...view.players.flatMap(({ line, held }) => (view.result ? [...line, ...held] : line)),
      ...view.events.flatMap((e) => (e.type === "played" || e.type === "started" ? [e.tile] : [])),
    ].map(id),
  );
  for (const tile of tilesIn(update)) {
    if (!known.has(id(tile))) throw new Error(`Seat ${view.seat} was sent ${tile}`);
  }
}
