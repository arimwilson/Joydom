import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/server/worker.ts" with { type: "cf-worker" };
import { times } from "./src/server/times.ts";

export default defineConfig({
  worker: {
    name: "joyce-dominoes",
    entrypoint,
    compatibilityDate: "2026-12-17",
    domains: ["joycedominoes.ariwilson.com"],
    previewUrls: true,
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: { TIMES: bindings.json(times) },
    exports: { Game: exports.durableObject({ storage: "sqlite" }) },
  },
});
