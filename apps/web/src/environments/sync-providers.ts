import type { EnvironmentProviders } from '@angular/core';

/**
 * Resume-code sync (ADR 0017) needs the progress server (apps/api), so it is off in every normal
 * build, including the public site: progress stays on the device. The `live` build configuration
 * swaps this file for sync-providers.live.ts (npm run start:live, with npm run api). A file swap,
 * not a flag: a constant imported from another file is not folded, so the sync code would ship.
 */
export const SYNC_PROVIDERS: EnvironmentProviders[] = [];
