import { MAX_NAME, NO_NAME, tidy } from "./messages";

export { Game } from "./live-game";

// Letters and numbers that can't be mistaken for each other. There are 32, so a byte picks one
// evenly.
const letters = "abcdefghijkmnpqrstuvwxyz23456789";

const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(10)), (byte) => letters[byte % 32]).join("");

export default {
  async fetch(request, _env, { exports }) {
    const { pathname } = new URL(request.url);
    if (request.method === "POST" && pathname === "/api/games") {
      const code = newCode();
      return Response.json({ code, key: await exports.Game.getByName(code).create() });
    }
    if (request.method === "POST" && pathname === "/api/one-tap-games") {
      const name = tidy((await request.text()).slice(0, 100)).slice(0, MAX_NAME) || NO_NAME;
      const code = newCode();
      return Response.json({ code, key: await exports.Game.getByName(code).create(name) });
    }
    const code = pathname.match(/^\/api\/games\/(\w+)$/)?.[1];
    if (code && request.headers.get("Upgrade") === "websocket") {
      return exports.Game.getByName(code).fetch(request);
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
