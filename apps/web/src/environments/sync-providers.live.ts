import type { EnvironmentProviders } from '@angular/core';
import { makeEnvironmentProviders } from '@angular/core';
import { provideProgressSync, SYNC_API_URL } from '@jic/data-access/sync';
import { API_ORIGIN } from './api-origin';

/** Live mode: progress is also kept on the progress server under the resume code. See sync-providers.ts. */
export const SYNC_PROVIDERS: EnvironmentProviders[] = [
  makeEnvironmentProviders([{ provide: SYNC_API_URL, useValue: `${API_ORIGIN}/api/progress` }]),
  provideProgressSync(),
];
