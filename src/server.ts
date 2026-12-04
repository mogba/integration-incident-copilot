import fastify from "fastify";
import { attempt } from "./core/result.ts";

const server = fastify({ logger: true });

server.get("/health", async () => ({ status: "ok" }));

const started = await attempt(() =>
  server.listen({ port: 3000, host: "127.0.0.1" }),
);
if (!started.result) {
  server.log.error(started.error);
  process.exitCode = 1;
}
