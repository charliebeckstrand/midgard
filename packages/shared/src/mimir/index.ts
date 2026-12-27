/**
 * The types of the Mimir API, in asgard, from its OpenAPI spec, and its client
 * in the browser. The places, the picks, the numbers, and the vinyl apps call
 * Mimir through the gateway, and each reads these types, so the apps cannot
 * disagree about a shape. `pnpm --filter shared openapi` generates `openapi.d.ts` from the spec
 * on the `main` branch of asgard.
 */
export { createMimirClient } from './client'
export type { components, paths } from './openapi'
