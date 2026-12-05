/**
 * Where the API (apps/api) answers: '' means this site's own origin, where the dev proxy (or a host
 * serving both) routes /api. The `github-pages-live` build swaps this file for api-origin.pages.ts,
 * the hosted API (docs/hosting.md, ADR 0019). Only live builds read it.
 */
export const API_ORIGIN = '';
