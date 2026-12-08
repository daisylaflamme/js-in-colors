import { TestBed } from '@angular/core/testing';
import { AVATAR_ART, CONCEPT_INFO, type Concept } from '@jic/shared';
import {
  drawPassPicture,
  fitCodeSize,
  passPictureFileName,
  passPictureText,
  type PassPictureContext,
  PassPictureExport,
  type PassPicturePalette,
} from './pass-picture';

const palette: PassPicturePalette = {
  card: 'accent',
  ink: 'ink',
  surface: 'white',
  object: 'orange',
  concepts: Object.fromEntries(
    (Object.keys(CONCEPT_INFO) as Concept[]).map((c) => [c, `fill-${c}`]),
  ) as Record<Concept, string>,
};

const data = { code: 'swift-dog-11', avatarId: 'fox', finished: 4, total: 10 } as const;

/** A 2D context that records texts and fills, and measures text as 0.6 em per character. */
function fakeContext() {
  const texts: string[] = [];
  const fills: string[] = [];
  const noop = () => undefined;
  const ctx = {
    font: '',
    fillStyle: '' as PassPictureContext['fillStyle'],
    strokeStyle: '' as PassPictureContext['strokeStyle'],
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    letterSpacing: '0px',
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    beginPath: noop,
    roundRect: noop,
    stroke: noop,
    fillRect: noop,
    fill(this: { fillStyle: unknown }) {
      fills.push(String(this.fillStyle));
    },
    fillText(text: string) {
      texts.push(text);
    },
    measureText(this: { font: string }, text: string) {
      const px = Number(/(\d+)px/.exec(this.font)?.[1] ?? 10);
      return { width: text.length * px * 0.6 } as TextMetrics;
    },
  };
  return { ctx: ctx as unknown as PassPictureContext, texts, fills };
}

describe('pass picture', () => {
  it('is named after the code', () => {
    expect(passPictureFileName('swift-dog-11')).toBe('explorer-pass-swift-dog-11.png');
  });

  it('shows the card only: label, code and lessons, and nothing personal', () => {
    const { ctx, texts, fills } = fakeContext();
    drawPassPicture(ctx, data, palette, () => ({}) as Path2D);
    expect(texts).toEqual(['EXPLORER PASS', 'swift-dog-11', '4 of 10 lessons']);
    expect(passPictureText(data).count).toBe('4 of 10 lessons');
    expect(fills).toContain('accent'); // the card
    expect(fills).toContain('orange'); // the fox
    expect(fills).toContain('fill-string'); // a shape in the corner
    // Every filled avatar part is drawn.
    expect(fills.filter((f) => f === 'orange')).toHaveLength(
      AVATAR_ART.fox.filter((p) => p.fill === 'object').length,
    );
  });

  it('shrinks a long code to fit beside the avatar', () => {
    const { ctx } = fakeContext();
    expect(fitCodeSize(ctx, 'red-owl-17')).toBe(96);
    expect(fitCodeSize(ctx, 'sparkly-octopus-99')).toBeLessThan(96);
  });

  it('says it could not when the browser has no canvas', async () => {
    const created: HTMLAnchorElement[] = [];
    const exporter = TestBed.inject(PassPictureExport);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const create = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = create(tag);
      if (tag === 'a') created.push(el as HTMLAnchorElement);
      return el;
    });
    expect(await exporter.download(data)).toBe(false);
    expect(created).toHaveLength(0);
    vi.restoreAllMocks();
  });
});
