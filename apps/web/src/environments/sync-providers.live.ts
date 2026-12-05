import type { EnvironmentProviders } from '@angular/core';
import { provideProgressSync } from '@jic/data-access/sync';

/** Live mode: progress is also kept on the progress server under the resume code. See sync-providers.ts. */
export const SYNC_PROVIDERS: EnvironmentProviders[] = [provideProgressSync()];
