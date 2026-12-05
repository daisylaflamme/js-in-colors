/**
 * The hosted API for the public site (docs/hosting.md, ADR 0019): the address of the Fly.io app,
 * which must match `app` in fly.toml. Origin only (no path, no trailing slash). See api-origin.ts.
 */
export const API_ORIGIN = 'https://js-in-colors-api.fly.dev';
