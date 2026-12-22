/**
 * User-agent device, OS and browser classification for storefront analytics.
 *
 * Shared by the client tracker (navigator.userAgent) and the tracking route
 * (request UA) so both agree on the categories shown in the dashboard.
 */
export const DEVICE_TYPES = ["mobile", "tablet", "desktop", "bot", "other"] as const;

export type DeviceType = (typeof DEVICE_TYPES)[number];

export const DEVICE_OS_TYPES = [
  "ios",
  "android",
  "windows",
  "macos",
  "linux",
  "chromeos",
  "other",
] as const;

export type DeviceOs = (typeof DEVICE_OS_TYPES)[number];

export const BROWSER_TYPES = ["chrome", "safari", "firefox", "edge", "opera", "other"] as const;

export type BrowserType = (typeof BROWSER_TYPES)[number];

const BOT_PATTERN =
  /bot[-/. ]|crawler|spider|slurp|bingpreview|facebookexternalhit|telegrambot|discordbot|headlesschrome|phantomjs|lighthouse/i;
const TABLET_PATTERN = /ipad|tablet|playbook|silk/i;
const MOBILE_PATTERN = /iphone|ipod|android.*mobile|mobile|blackberry|opera mini|iemobile/i;
const ANDROID_PATTERN = /android/i;
const DESKTOP_PATTERN = /windows nt|macintosh|mac os x|x11|linux|cros/i;

const IOS_PATTERN = /iphone|ipad|ipod/i;
const BROWSER_EDGE_PATTERN = /edg(?:e|a|ios)?\//i;
const BROWSER_OPERA_PATTERN = /opr\//i;
const BROWSER_FIREFOX_PATTERN = /firefox\/|fxios\//i;
const BROWSER_CHROME_PATTERN = /chrome\/|crios\/|chromium\//i;
const BROWSER_SAFARI_PATTERN = /safari\//i;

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

export const detectOs = (
  userAgent: string | null | undefined,
  maxTouchPoints = 0,
): DeviceOs => {
  const ua = userAgent ?? "";

  if (IOS_PATTERN.test(ua) || (/macintosh/i.test(ua) && maxTouchPoints > 1)) {
    return "ios";
  }

  if (ANDROID_PATTERN.test(ua)) {
    return "android";
  }

  if (/cros/i.test(ua)) {
    return "chromeos";
  }

  if (/windows/i.test(ua)) {
    return "windows";
  }

  if (/macintosh|mac os x/i.test(ua)) {
    return "macos";
  }

  if (/linux|x11/i.test(ua)) {
    return "linux";
  }

  return "other";
};

/**
 * Browser detection, most specific token first: Edge, Opera, Chrome and
 * Firefox on iOS all also carry "Safari" (or "Chrome").
 */
export const detectBrowser = (userAgent: string | null | undefined): BrowserType => {
  const ua = userAgent ?? "";

  if (BROWSER_EDGE_PATTERN.test(ua)) {
    return "edge";
  }

  if (BROWSER_OPERA_PATTERN.test(ua)) {
    return "opera";
  }

  if (BROWSER_FIREFOX_PATTERN.test(ua)) {
    return "firefox";
  }

  if (BROWSER_CHROME_PATTERN.test(ua)) {
    return "chrome";
  }

  if (BROWSER_SAFARI_PATTERN.test(ua)) {
    return "safari";
  }

  return "other";
};

export const detectClient = (
  userAgent: string | null | undefined,
  maxTouchPoints = 0,
): { device: DeviceType; os: DeviceOs; browser: BrowserType } => ({
  device: detectDeviceType(userAgent, maxTouchPoints),
  os: detectOs(userAgent, maxTouchPoints),
  browser: detectBrowser(userAgent),
});
