/**
 * Focal-point presets and transform helpers for event hero/card images.
 * Stored on events as `imagePosition`, `imageScale`, `imageTranslateX`, `imageTranslateY`.
 */

export const EVENT_IMAGE_POSITIONS = [
  { id: 'center', css: 'center' },
  { id: 'top', css: 'top' },
  { id: 'bottom', css: 'bottom' },
  { id: 'left', css: 'left' },
  { id: 'right', css: 'right' },
];

export const DEFAULT_EVENT_IMAGE_POSITION = EVENT_IMAGE_POSITIONS[0].id;
export const DEFAULT_EVENT_IMAGE_SCALE = 1;
export const DEFAULT_EVENT_IMAGE_TRANSLATE = 0;

export const EVENT_IMAGE_SCALE_MIN = 0.2;
export const EVENT_IMAGE_SCALE_MAX = 2;
export const EVENT_IMAGE_SCALE_STEP = 0.05;

export const EVENT_IMAGE_TRANSLATE_MIN = -40;
export const EVENT_IMAGE_TRANSLATE_MAX = 40;
export const EVENT_IMAGE_TRANSLATE_STEP = 1;

const EVENT_IMAGE_ANCHORS = {
  center: { left: '50%', top: '50%', baseX: '-50%', baseY: '-50%', origin: 'center center' },
  top: { left: '50%', top: '0%', baseX: '-50%', baseY: '0%', origin: 'center top' },
  bottom: { left: '50%', top: '100%', baseX: '-50%', baseY: '-100%', origin: 'center bottom' },
  left: { left: '0%', top: '50%', baseX: '0%', baseY: '-50%', origin: 'left center' },
  right: { left: '100%', top: '50%', baseX: '-100%', baseY: '-50%', origin: 'right center' },
};

/** @param {string | undefined | null} position */
export function getEventImageObjectPosition(position) {
  const match = EVENT_IMAGE_POSITIONS.find((item) => item.id === position);
  return match?.css ?? 'center';
}

function normalizeScale(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_EVENT_IMAGE_SCALE;
  return Math.min(EVENT_IMAGE_SCALE_MAX, Math.max(EVENT_IMAGE_SCALE_MIN, n));
}

function normalizeTranslate(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_EVENT_IMAGE_TRANSLATE;
  return Math.min(EVENT_IMAGE_TRANSLATE_MAX, Math.max(EVENT_IMAGE_TRANSLATE_MIN, n));
}

/**
 * Styles for a cover-sized image that overflows the frame so pan/zoom happen
 * before `overflow: hidden` clips — not after `object-cover` crops.
 *
 * @param {{ imagePosition?: string, imageScale?: number, imageTranslateX?: number, imageTranslateY?: number } | null | undefined} framing
 */
export function getEventCoverImageStyle(framing) {
  const position = framing?.imagePosition ?? DEFAULT_EVENT_IMAGE_POSITION;
  const anchor = EVENT_IMAGE_ANCHORS[position] ?? EVENT_IMAGE_ANCHORS.center;
  const scale = normalizeScale(framing?.imageScale);
  const translateX = normalizeTranslate(framing?.imageTranslateX);
  const translateY = normalizeTranslate(framing?.imageTranslateY);

  const transform = `translate(calc(${anchor.baseX} + ${translateX}%), calc(${anchor.baseY} + ${translateY}%)) scale(${scale})`;

  return {
    left: anchor.left,
    top: anchor.top,
    transform,
    transformOrigin: anchor.origin,
    minWidth: '100%',
    minHeight: '100%',
    width: 'auto',
    height: 'auto',
  };
}

export const DEFAULT_EVENT_IMAGE_FRAMING = {
  imagePosition: DEFAULT_EVENT_IMAGE_POSITION,
  imageScale: DEFAULT_EVENT_IMAGE_SCALE,
  imageTranslateX: DEFAULT_EVENT_IMAGE_TRANSLATE,
  imageTranslateY: DEFAULT_EVENT_IMAGE_TRANSLATE,
};
