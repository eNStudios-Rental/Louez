import { getStorageRelativePath } from "./image";

/**
 * Source upload cap for hero videos. Files above this are rejected before
 * transcoding; the stored output is budgeted separately below.
 */
export const MAX_HERO_VIDEO_SIZE = 20 * 1024 * 1024;

/**
 * Stored hero video size budget. The upload pipeline transcodes with a
 * quality-first ladder and refuses the upload if it cannot fit under this.
 */
export const MAX_HERO_VIDEO_OUTPUT_SIZE = 4 * 1024 * 1024;

/**
 * Hero videos are short, muted background loops. Longer clips are rejected
 * with a clear error instead of being silently trimmed.
 */
export const MAX_HERO_VIDEO_DURATION_SECONDS = 15;

/** Hero videos must be uploaded MP4 assets in our configured public storage. */
export const isValidHeroVideoUrl = (value: string): boolean => {
  const path = getStorageRelativePath(value);
  return path !== null && /^[a-zA-Z0-9/_-]+\.mp4$/i.test(path);
};

export const isOwnedHeroVideoUrl = (value: string, ownerPrefix: string): boolean => {
  const path = getStorageRelativePath(value);
  if (path === null) return false;
  const prefix = ownerPrefix.replace(/^\/+|\/+$/g, "");
  return path.startsWith(`${prefix}/`) && isValidHeroVideoUrl(value);
};
