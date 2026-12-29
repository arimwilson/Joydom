import { DurableObject } from "cloudflare:workers";
import type { Random } from "../game/game";
import { type Update, parseMessage } from "./messages";
import {
  type Room,
  VERSION,
  deletedAt,
  newRoom,
  nextDue,
  oneTapRoom,
  playComputer,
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

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.room = ctx.storage.kv.get<Room>("room") ?? null;
    this.saved = JSON.stringify(this.room);
    // Answering "still here" doesn't wake the game.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  /**
   * Creates this game, or returns null if its code is already used. With a name, it's a one-tap
   * game, and the key is for that person's seat.
   */
  create(name?: string): { key: string } | null {
    if (this.room) return null;
    const key = crypto.randomUUID();
    const now = Date.now();
    this.room = name === undefined ? newRoom(now) : oneTapRoom(name, key, now, random);
    this.update();
    return { key };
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
      const known = [...room.seats, ...room.waiting].some(({ key }) => key && key === message.key);
      const key =
        message.key && (known || room.removed.includes(message.key))
          ? message.key
          : crypto.randomUUID();
      remember(socket, key);
      return this.update(socket, { key });
    }

    const { key } = connection(socket);
    if (!message || !key) return socket.close(1008, "That isn't a message this game knows");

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
    playComputer(room, now, this.env.TIMES, random);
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
