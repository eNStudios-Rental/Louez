import "server-only";

import { FilesError, handlers, type FilesPlugin } from "files-sdk";

import { log } from "@/lib/evlog";

import { HERO_VIDEO_ERROR_CODES } from "./hero-video-upload";
import { HeroVideoTranscodeError, transcodeHeroVideo } from "./util.hero-video-transcode";

/**
 * Transcodes every hero video upload before the adapter stores it. The
 * original upload never reaches object storage; the adapter receives the
 * compressed MP4 bytes and `video/mp4` content type.
 *
 * Requires `ffmpeg` (and optionally `ffprobe`) on the server. The container
 * image installs them in `docker/Dockerfile.web`; self-hosted deployments must
 * provide them on the runtime PATH.
 */
export const heroVideoTranscodePlugin = (): FilesPlugin => ({
  name: "hero-video-transcode",
  wrap: handlers({
    upload: async (operation, next) => {
      let body: Uint8Array;
      try {
        body = await transcodeHeroVideo(operation.body);
      } catch (error) {
        const code =
          error instanceof HeroVideoTranscodeError
            ? error.code
            : HERO_VIDEO_ERROR_CODES.transcodeFailed;
        const detail =
          error instanceof HeroVideoTranscodeError
            ? error.detail
            : error instanceof Error
              ? error.message
              : "Unknown transcode error";

        log.error("hero-video", `Transcode failed for ${operation.key}: ${code} (${detail})`);
        throw new FilesError("Provider", code);
      }

      return next({
        ...operation,
        body,
        options: { ...operation.options, contentType: "video/mp4" },
      });
    },
  }),
});
