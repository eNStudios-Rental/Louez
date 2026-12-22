import { MAX_HERO_VIDEO_OUTPUT_SIZE } from "@louez/validations";

export interface HeroVideoTranscodeStep {
  /** Width cap in pixels. The scale filter never upscales narrower sources. */
  maxWidth: number;
  /** x264 constant rate factor. Never exceeds {@link HERO_VIDEO_MAX_CRF}. */
  crf: number;
}

/**
 * Quality-first encode ladder: start at 1080p-equivalent CRF 23, then step
 * down resolution, then quality, stopping before CRF 30.
 */
export const HERO_VIDEO_TRANSCODE_LADDER = [
  { maxWidth: 1600, crf: 23 },
  { maxWidth: 1280, crf: 23 },
  { maxWidth: 1280, crf: 26 },
  { maxWidth: 1280, crf: 28 },
] as const satisfies readonly HeroVideoTranscodeStep[];

export const HERO_VIDEO_MAX_CRF = 30;
export const HERO_VIDEO_MAX_FPS = 30;

export const HERO_VIDEO_TRANSCODE_TIMEOUT_MS = 120_000;
export const HERO_VIDEO_PROBE_TIMEOUT_MS = 10_000;
export const HERO_VIDEO_DURATION_TOLERANCE_SECONDS = 0.5;

/**
 * Hard cap passed to ffmpeg's `-fs` so a pathological source cannot fill the
 * temp volume. Well above the output budget; anything above the budget still
 * moves down the ladder and fails if it never fits.
 */
export const HERO_VIDEO_TRANSCODE_SAFETY_BYTES = MAX_HERO_VIDEO_OUTPUT_SIZE * 8;
