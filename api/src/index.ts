import { app } from "./app";
import { env } from "./env";

const server = Bun.serve({ port: env.PORT, fetch: app.fetch, maxRequestBodySize: 16 * 1024 });
console.log(`Natal API (${env.NODE_ENV}) listening on http://localhost:${server.port}`);
