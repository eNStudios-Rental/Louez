/**
 * User-agent device classification for storefront analytics.
 *
 * Shared by the client tracker (navigator.userAgent) and the tracking route
 * (request UA) so both agree on the categories shown in the dashboard.
 */
export const DEVICE_TYPES = ["mobile", "tablet", "desktop", "bot", "other"] as const;

export type DeviceType = (typeof DEVICE_TYPES)[number];

const BOT_PATTERN =
  /bot[-/. ]|crawler|spider|slurp|bingpreview|facebookexternalhit|telegrambot|discordbot|headlesschrome|phantomjs|lighthouse/i;
const TABLET_PATTERN = /ipad|tablet|playbook|silk/i;
const MOBILE_PATTERN = /iphone|ipod|android.*mobile|mobile|blackberry|opera mini|iemobile/i;
const ANDROID_PATTERN = /android/i;
const DESKTOP_PATTERN = /windows nt|macintosh|mac os x|x11|linux|cros/i;

/**
 * Classify a user agent into a device type.
 *
 * `maxTouchPoints` lets the caller disambiguate iPadOS 13+ Safari, which
 * reports a desktop "Macintosh" user agent while still exposing touch points.
 */
export const detectDeviceType = (
  userAgent: string | null | undefined,
  maxTouchPoints = 0,
): DeviceType => {
  const ua = userAgent ?? "";

  if (BOT_PATTERN.test(ua)) {
    return "bot";
  }

  if (TABLET_PATTERN.test(ua) || (/macintosh/i.test(ua) && maxTouchPoints > 1)) {
    return "tablet";
  }

  if (MOBILE_PATTERN.test(ua)) {
    return "mobile";
  }

  // Android without a "Mobile" marker is a tablet (e.g. Chrome on a tablet).
  if (ANDROID_PATTERN.test(ua)) {
    return "tablet";
  }

  if (DESKTOP_PATTERN.test(ua)) {
    return "desktop";
  }

  return "other";
};
