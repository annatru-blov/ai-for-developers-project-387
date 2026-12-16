import type { CreateClientConfig } from "./api/client.gen.ts";

/**
 * Runtime config of the generated SDK client. The contract has no `/api` prefix: the Vite proxy
 * strips it before the request reaches the backend. The URL is absolute because `fetch` outside
 * a browser (component tests) does not resolve relative URLs.
 */
export const createClientConfig: CreateClientConfig = (config) => ({
  ...config,
  baseUrl: `${window.location.origin}/api`,
});
