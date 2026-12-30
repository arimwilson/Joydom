import { isAvatar, tidy } from "./messages";

export { Game } from "./live-game";

// Letters and numbers that can't be mistaken for each other. There are 32, so a byte picks one
// evenly.
const letters = "abcdefghijkmnpqrstuvwxyz23456789";

const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(10)), (byte) => letters[byte % 32]).join("");

/** Whether this is a laptop running the game for itself, which has no certificate. */
const isLocal = (hostname: string) => /^(localhost|[\d.]+)$/.test(hostname);

export default {
  async fetch(request, env, { exports }) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (url.protocol === "http:" && !isLocal(url.hostname)) {
      url.protocol = "https:";
      return Response.redirect(url.href, 301);
    }
    if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request);

    if (request.method === "POST" && pathname === "/api/games") {
      const code = newCode();
      return Response.json({ code, key: await exports.Game.getByName(code).create() });
    }
    if (request.method === "POST" && pathname === "/api/one-tap-games") {
      const params = new URLSearchParams((await request.text()).slice(0, 500));
      const name = tidy(params.get("name") ?? "");
      const avatar = params.get("avatar");
      const you = { name, avatar: isAvatar(avatar) ? avatar : undefined };
      const code = newCode();
      return Response.json({ code, key: await exports.Game.getByName(code).create(you) });
    }
    const code = pathname.match(/^\/api\/games\/(\w+)$/)?.[1];
    if (code && request.headers.get("Upgrade") === "websocket") {
      return exports.Game.getByName(code).fetch(request);
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
