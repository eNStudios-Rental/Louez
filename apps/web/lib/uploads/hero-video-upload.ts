import { MAX_HERO_VIDEO_SIZE } from "@louez/validations";

/**
 * Error codes shared by the hero video upload route, hook and UI. Each code is
 * also the translation key under `dashboard.onlineStore.home`.
 */
export const HERO_VIDEO_ERROR_CODES = {
  notMp4: "videoNotMp4",
  tooLarge: "videoTooLarge",
  tooLong: "videoTooLong",
  transcodeUnavailable: "videoTranscodeUnavailable",
  transcodeFailed: "videoTranscodeFailed",
  transcodeTooLarge: "videoTranscodeTooLarge",
} as const;

export type HeroVideoErrorCode = (typeof HERO_VIDEO_ERROR_CODES)[keyof typeof HERO_VIDEO_ERROR_CODES];

const HERO_VIDEO_ERROR_CODE_VALUES: readonly string[] = Object.values(HERO_VIDEO_ERROR_CODES);

export const isHeroVideoErrorCode = (value: string): value is HeroVideoErrorCode =>
  HERO_VIDEO_ERROR_CODE_VALUES.includes(value);

export const getHeroVideoErrorCode = (error: unknown): HeroVideoErrorCode | null => {
  if (!(error instanceof Error)) return null;
  return isHeroVideoErrorCode(error.message) ? error.message : null;
};

export const getHeroVideoUploadIssue = (file: {
  name: string;
  size: number;
  type: string;
}): HeroVideoErrorCode | null => {
  if (file.type !== "video/mp4" || !file.name.toLowerCase().endsWith(".mp4")) {
    return HERO_VIDEO_ERROR_CODES.notMp4;
  }
  if (file.size > MAX_HERO_VIDEO_SIZE) {
    return HERO_VIDEO_ERROR_CODES.tooLarge;
  }
  return null;
};
