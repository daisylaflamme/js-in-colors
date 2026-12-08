/**
 * Explorer Pass avatars (docs/mockups/pass-and-settings.md): preset pictures only, never a photo
 * or a name. Original artwork, drawn as SVG paths on a 48 x 48 grid so the same parts serve the
 * <jic-avatar> component and the pass picture (canvas).
 */
export const AVATAR_IDS = ['fox'] as const;
export type AvatarId = (typeof AVATAR_IDS)[number];
export const DEFAULT_AVATAR: AvatarId = 'fox';

/** Which design token fills a part. `none` draws the outline only. */
export type AvatarFill = 'object' | 'surface' | 'ink' | 'none';

export interface AvatarPart {
  readonly d: string;
  readonly fill: AvatarFill;
  /** Outlined with the shape stroke (default true). */
  readonly outline?: boolean;
}

export const AVATAR_SIZE = 48;

export const AVATAR_ART: Readonly<Record<AvatarId, readonly AvatarPart[]>> = {
  fox: [
    // head with two pointed ears
    {
      d: 'M9 21 6.5 4.5 18.5 13Q24 11.5 29.5 13L41.5 4.5 39 21Q43.5 29 39.5 36.5 34 44.5 24 44.5 14 44.5 8.5 36.5 4.5 29 9 21z',
      fill: 'object',
    },
    // inner ears
    { d: 'M10 9.5 11.2 17.5 15.8 14.2z', fill: 'surface', outline: false },
    { d: 'M38 9.5 36.8 17.5 32.2 14.2z', fill: 'surface', outline: false },
    // light muzzle
    { d: 'M13.5 31Q24 25 34.5 31 33 42.5 24 42.5 15 42.5 13.5 31z', fill: 'surface', outline: false },
    // eyes
    { d: 'M18 22a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z', fill: 'surface' },
    { d: 'M30 22a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z', fill: 'surface' },
    { d: 'M18.6 24a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z', fill: 'ink', outline: false },
    { d: 'M30.6 24a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z', fill: 'ink', outline: false },
    // nose
    { d: 'M21.8 32.2h4.4L24 34.8z', fill: 'ink' },
    // smile
    { d: 'M20 37.2Q24 40 28 37.2', fill: 'none' },
  ],
};

export function isAvatarId(value: unknown): value is AvatarId {
  return AVATAR_IDS.includes(value as AvatarId);
}
