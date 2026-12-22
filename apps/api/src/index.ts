import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { app } from "./app.js";
import { env } from "./env.js";
import { seedIfNeeded } from "./seed.js";

await seedIfNeeded();

const webDist = resolve(process.cwd(), "../web/dist");
if (existsSync(webDist)) {
  app.use("/*", serveStatic({ root: webDist }));
  app.get("*", serveStatic({ path: resolve(webDist, "index.html") }));
}

serve({ fetch: app.fetch, port: env.port }, () => {
  console.log(`API listening on http://localhost:${env.port}`);
});
