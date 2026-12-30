import { DurableObject } from "cloudflare:workers";
import type { Random } from "../game/game";
import type { Reaction } from "../game/reactions";
import { Feelings } from "./feelings";
import { type Reacted, type Theme, type Update, parseMessage } from "./messages";
import {
  type Newcomer,
  type Room,
  VERSION,
  deletedAt,
  newRoom,
  nextDue,
  oneTapRoom,
  playComputers,
  receive,
  screenFor,
  settle,
} from "./room";

const random: Random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

/** What we remember about a connection while the game sleeps. */
interface Connection {
  /** Null until it says hello. */
  key: string | null;
  since: number;
}

/**
 * One live game (§3). It handles one message at a time and saves after every change, so it can
 * sleep or restart at any point. The rules are in src/game, and who sits where is in room.ts.
 */
export class Game extends DurableObject<Env> {
  /** Null if nobody ever created this game, or it's been deleted. */
  private room: Room | null;
  /** The room as it was last saved. */
  private saved: string;
  /** When each person last reacted, by their key. It's fine to forget this while the game sleeps. */
  private reactedAt = new Map<string, number>();
  private feelings: Feelings;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.room = ctx.storage.kv.get<Room>("room") ?? null;
    this.saved = JSON.stringify(this.room);
    this.feelings = new Feelings(this.room, env.TIMES, random, (reacted) => this.show(reacted));
    // Answering "still here" doesn't wake the game.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  /** Creates this game. With someone to play it, it's a one-tap game, and returns their key. */
  create(theme: Theme, you?: Newcomer): string {
    if (this.room) throw new Error("This code is already used");
    const key = crypto.randomUUID();
    const now = Date.now();
    this.room = you ? oneTapRoom(theme, you, key, now, random) : newRoom(theme, now);
    this.update();
    return key;
  }

  fetch(): Response {
    const { 0: browser, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    remember(server, null);
    return new Response(null, { status: 101, webSocket: browser });
  }

  webSocketMessage(socket: WebSocket, data: string | ArrayBuffer) {
    const { room } = this;
    if (room?.version !== VERSION) {
      send(socket, { screen: { type: "noGame", oldVersion: room !== null } });
      return socket.close(1000);
    }

    const message = parseMessage(data);
    if (message?.type === "hello") {
      const keys = [...room.seats, ...room.waiting].map((person) => person.key);
      const known = [...keys, ...room.removed].find((key) => key && key === message.key);
      const key = known ?? crypto.randomUUID();
      remember(socket, key);
      return this.update(socket, { key });
    }

    const { key } = connection(socket);
    if (!message || !key) return socket.close(1008, "That isn't a message this game knows");
    if (message.type === "react") return this.react(room, key, message.reaction);

    const now = Date.now();
    const next = structuredClone(room);
    const refused = receive(next, key, message, now, random);
    if (refused) return this.update(socket, { refused });

    next.changed = now;
    this.room = next;
    if (message.type === "leave") {
      remember(socket, null);
      socket.close(1000);
    }
    this.update(socket, { refused: null });
  }

  /**
   * Passes a reaction to everyone at the table. The room doesn't change, so nothing is saved, and
   * nobody's turn waits.
   */
  private react(room: Room, key: string, reaction: Reaction) {
    const seat = room.seats.findIndex((each) => each.key === key);
    if (!room.game || seat < 0) return;
    const now = Date.now();
    if (now - (this.reactedAt.get(key) ?? 0) < this.env.TIMES.betweenReactions) return;
    this.reactedAt.set(key, now);
    this.show({ seat, reaction });
  }

  /** Sends a reaction to everyone with a seat at the table. */
  private show(reacted: Reacted) {
    const seated = new Set(this.room?.game ? this.room.seats.map((each) => each.key) : []);
    for (const socket of this.ctx.getWebSockets()) {
      const { key } = connection(socket);
      const listening = socket.readyState === WebSocket.OPEN && key && seated.has(key);
      if (listening) socket.send(JSON.stringify(reacted));
    }
  }

  webSocketClose() {
    this.update();
  }

  webSocketError() {
    this.update();
  }

  async alarm() {
    const { room } = this;
    if (!room) return;
    const now = Date.now();
    if (deletedAt(room, this.env.TIMES) <= now) {
      this.room = null;
      for (const socket of this.ctx.getWebSockets()) {
        send(socket, { screen: { type: "noGame", oldVersion: false } });
        socket.close(1000);
      }
      return this.ctx.storage.deleteAll();
    }
    if (room.version !== VERSION) return this.ctx.storage.setAlarm(deletedAt(room, this.env.TIMES));
    playComputers(room, now, this.env.TIMES, random);
    this.update();
  }

  /**
   * Brings the room up to date, saves it, and sends everyone their screen if anything changed.
   * `asker` always gets an answer.
   */
  private update(asker?: WebSocket, answer?: Omit<Update, "screen">) {
    const { room, ctx } = this;
    if (room?.version !== VERSION) return;
    const times = this.env.TIMES;
    const now = Date.now();

    const sockets = ctx.getWebSockets().filter((socket) => {
      if (socket.readyState !== WebSocket.OPEN) return false;
      if (this.lastHeard(socket) + times.silent > now) return true;
      socket.close(1000, "Silent for too long");
      return false;
    });
    const keys = sockets.flatMap((socket) => connection(socket).key ?? []);
    settle(room, new Set(keys), now, times, random);
    this.feelings.notice(room);

    const state = JSON.stringify(room);
    const changed = state !== this.saved;
    if (changed) {
      ctx.storage.kv.put("room", room);
      this.saved = state;
    }
    for (const socket of sockets) {
      const { key } = connection(socket);
      if (!key || !(changed || socket === asker)) continue;
      send(socket, { screen: screenFor(room, key), ...(socket === asker && answer) });
    }

    const silentAt = sockets.map((socket) => this.lastHeard(socket) + times.silent);
    void ctx.storage.setAlarm(Math.min(nextDue(room, now, times), ...silentAt));
  }

  private lastHeard(socket: WebSocket): number {
    const ping = this.ctx.getWebSocketAutoResponseTimestamp(socket);
    return Math.max(connection(socket).since, ping?.getTime() ?? 0);
  }
}

const connection = (socket: WebSocket) => socket.deserializeAttachment() as Connection;

const remember = (socket: WebSocket, key: string | null) =>
  socket.serializeAttachment({ key, since: Date.now() } satisfies Connection);

const send = (socket: WebSocket, update: Update) => socket.send(JSON.stringify(update));
