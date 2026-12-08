import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import {
  AVATAR_ART,
  AVATAR_SIZE,
  type AvatarFill,
  type AvatarId,
  CONCEPT_INFO,
  type Concept,
  SHAPE_PATHS,
  WIDE_SHAPES,
} from '@jic/shared';
import { PASS_CARD_CONCEPTS } from '@jic/ui';

/** The picture is the pass card only (docs/mockups/pass-and-settings.md), drawn big enough to stay sharp. */
export const PASS_PICTURE_WIDTH = 1200;
export const PASS_PICTURE_HEIGHT = 600;

const DISPLAY_FONT = "'Baloo 2'";
const BODY_FONT = "'Nunito'";
const CODE_FONT = "ui-monospace, 'Cascadia Mono', 'Courier New', monospace";

/** `explorer-pass-swift-dog-11.png`. */
export function passPictureFileName(code: string): string {
  return `explorer-pass-${code}.png`;
}

/** What the picture shows: no name, nothing personal. */
export interface PassPictureData {
  readonly code: string;
  readonly avatarId: AvatarId;
  readonly finished: number;
  readonly total: number;
}

/** Raw design tokens: themes never change them, so the picture looks the same on every device. */
export interface PassPicturePalette {
  readonly card: string;
  readonly ink: string;
  readonly surface: string;
  readonly object: string;
  readonly concepts: Readonly<Record<Concept, string>>;
}

export type PassPictureContext = Pick<
  CanvasRenderingContext2D,
  | 'save'
  | 'restore'
  | 'translate'
  | 'scale'
  | 'beginPath'
  | 'roundRect'
  | 'fill'
  | 'stroke'
  | 'fillRect'
  | 'fillText'
  | 'measureText'
  | 'fillStyle'
  | 'strokeStyle'
  | 'lineWidth'
  | 'lineCap'
  | 'lineJoin'
  | 'font'
  | 'textAlign'
  | 'textBaseline'
  | 'letterSpacing'
>;

/** Makes a Path2D from SVG path data (injected: test DOMs have no Path2D). */
export type PathFactory = (d: string) => Path2D;

/** The words on the picture (the same as on the card). */
export function passPictureText(data: PassPictureData): { label: string; code: string; count: string } {
  return {
    label: 'EXPLORER PASS',
    code: data.code,
    count: `${data.finished} of ${data.total} lessons`,
  };
}

/** Draws the pass card (PassCardComponent in @jic/ui is the same design: change both). */
export function drawPassPicture(
  ctx: PassPictureContext,
  data: PassPictureData,
  palette: PassPicturePalette,
  path: PathFactory,
): void {
  const words = passPictureText(data);
  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.fillRect(0, 0, PASS_PICTURE_WIDTH, PASS_PICTURE_HEIGHT);

  // The card: accent fill, ink border, the pressed shadow below it.
  ctx.fillStyle = palette.ink;
  ctx.beginPath();
  ctx.roundRect(40, 52, PASS_PICTURE_WIDTH - 80, PASS_PICTURE_HEIGHT - 80, 48);
  ctx.fill();
  ctx.fillStyle = palette.card;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(40, 40, PASS_PICTURE_WIDTH - 80, PASS_PICTURE_HEIGHT - 92, 48);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = palette.ink;
  ctx.font = `800 34px ${BODY_FONT}`;
  ctx.letterSpacing = '6px';
  ctx.fillText(words.label, 110, 140);
  ctx.letterSpacing = '0px';

  drawShapes(ctx, palette, path);
  drawAvatar(ctx, palette, path, data.avatarId, 100, 210, 240);

  ctx.fillStyle = palette.ink;
  ctx.font = `700 ${fitCodeSize(ctx, words.code)}px ${CODE_FONT}`;
  ctx.fillText(words.code, 390, 340);
  ctx.font = `800 44px ${DISPLAY_FONT}`;
  ctx.fillText(words.count, 392, 430);
  ctx.restore();
}

/** The code shrinks to fit beside the avatar (codes are 10 to 17 characters). */
export function fitCodeSize(ctx: Pick<PassPictureContext, 'font' | 'measureText'>, code: string): number {
  const room = PASS_PICTURE_WIDTH - 390 - 110;
  for (let px = 96; px > 40; px -= 4) {
    ctx.font = `700 ${px}px ${CODE_FONT}`;
    if (ctx.measureText(code).width <= room) return px;
  }
  return 40;
}

function drawShapes(ctx: PassPictureContext, palette: PassPicturePalette, path: PathFactory): void {
  const scale = 44 / 24;
  let x = PASS_PICTURE_WIDTH - 110;
  for (const concept of [...PASS_CARD_CONCEPTS].reverse()) {
    const shape = CONCEPT_INFO[concept].shape;
    const width = (WIDE_SHAPES.includes(shape) ? 32 : 24) * scale;
    x -= width;
    ctx.save();
    ctx.translate(x, 100);
    ctx.scale(scale, scale);
    ctx.fillStyle = palette.concepts[concept];
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    const shapePath = path(SHAPE_PATHS[shape]);
    ctx.fill(shapePath);
    ctx.stroke(shapePath);
    ctx.restore();
    x -= 16;
  }
}

function drawAvatar(
  ctx: PassPictureContext,
  palette: PassPicturePalette,
  path: PathFactory,
  avatarId: AvatarId,
  x: number,
  y: number,
  size: number,
): void {
  const fills: Record<AvatarFill, string | null> = {
    object: palette.object,
    surface: palette.surface,
    ink: palette.ink,
    none: null,
  };
  const scale = size / AVATAR_SIZE;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 1.75;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const part of AVATAR_ART[avatarId]) {
    const partPath = path(part.d);
    const fill = fills[part.fill];
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(partPath);
    }
    if (part.outline ?? true) ctx.stroke(partPath);
  }
  ctx.restore();
}

/**
 * "Download my pass picture": draws the card on a canvas and saves a PNG through an object URL
 * and a download link, all in the browser (no request, no Web Share), like CertificateExport.
 */
@Injectable({ providedIn: 'root' })
export class PassPictureExport {
  private readonly document = inject(DOCUMENT);

  /** Draws and downloads the PNG. Resolves false when the browser can't (no canvas). */
  async download(data: PassPictureData): Promise<boolean> {
    const blob = await this.toPng(data);
    if (!blob) return false;
    const url = URL.createObjectURL(blob);
    try {
      const link = this.document.createElement('a');
      link.href = url;
      link.download = passPictureFileName(data.code);
      link.hidden = true;
      this.document.body.append(link);
      link.click();
      link.remove();
    } finally {
      // Let the click start the download before the URL goes away.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return true;
  }

  async toPng(data: PassPictureData): Promise<Blob | null> {
    const canvas = this.document.createElement('canvas');
    canvas.width = PASS_PICTURE_WIDTH;
    canvas.height = PASS_PICTURE_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof Path2D === 'undefined') return null;
    await this.fontsReady();
    drawPassPicture(ctx, data, this.palette(), (d) => new Path2D(d));
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  }

  private async fontsReady(): Promise<void> {
    const fonts = this.document.fonts;
    if (!fonts) return;
    try {
      await Promise.all([fonts.load(`800 44px ${DISPLAY_FONT}`), fonts.load(`800 34px ${BODY_FONT}`)]);
    } catch {
      // Draw with the fallback font rather than not at all.
    }
  }

  private palette(): PassPicturePalette {
    const style = getComputedStyle(this.document.documentElement);
    const token = (name: string) => style.getPropertyValue(`--color-${name}`).trim();
    const concepts = Object.fromEntries(
      (Object.keys(CONCEPT_INFO) as Concept[]).map((c) => [c, token(c)]),
    ) as Record<Concept, string>;
    return {
      card: token('accent'),
      ink: token('ink'),
      surface: token('surface'),
      object: token('object'),
      concepts,
    };
  }
}
