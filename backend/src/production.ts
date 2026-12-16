import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import { type AppOptions, registerContractApi } from "./app.ts";
import { ajvOptions } from "./validation.ts";

export type ProductionAppOptions = AppOptions & {
  /** The built frontend (`frontend/dist`). */
  staticDir: string;
};

const apiPrefix = "/api";

/**
 * One process for production: the contract API under `/api` (as the Vite proxy does in dev) and the
 * built frontend everywhere else. Client routes (`/book`, `/admin`, ...) get `index.html`; an
 * unknown `/api/*` path stays a JSON 404.
 */
export function buildProductionApp({ staticDir, now, store, ...opts }: ProductionAppOptions) {
  const app = Fastify({ ...opts, ajv: ajvOptions });

  app.register(async (api) => registerContractApi(api, { now, store }), { prefix: apiPrefix });
  app.register(fastifyStatic, { root: staticDir, wildcard: false });

  app.setNotFoundHandler((request, reply) => {
    const path = request.url.split("?")[0];
    const isApi = path === apiPrefix || path.startsWith(`${apiPrefix}/`);
    if (isApi || (request.method !== "GET" && request.method !== "HEAD")) {
      return reply
        .code(404)
        .send({ code: "not_found", message: `Route ${request.method}:${path} not found` });
    }
    return reply.sendFile("index.html");
  });

  return app;
}
