import assert from "node:assert/strict";
import test from "node:test";

import { detectBrowser, detectClient, detectDeviceType, detectOs } from "./device";

test("detects bots before any platform token", () => {
  assert.equal(
    detectDeviceType(
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    ),
    "bot",
  );
  assert.equal(
    detectDeviceType("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/120 Safari/537.36"),
    "desktop",
  );
  assert.equal(
    detectDeviceType(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36 Twitterbot/1.0",
    ),
    "bot",
  );
});

test("detects tablets, including Android tablets without a Mobile marker", () => {
  assert.equal(
    detectDeviceType(
      "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
    ),
    "tablet",
  );
  assert.equal(
    detectDeviceType(
      "Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 Chrome/120 Safari/537.36",
    ),
    "tablet",
  );
  assert.equal(
    detectDeviceType(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15",
      5,
    ),
    "tablet",
  );
});

test("detects phones as mobile", () => {
  assert.equal(
    detectDeviceType(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
    ),
    "mobile",
  );
  assert.equal(
    detectDeviceType(
      "Mozilla/5.0 (Linux; Android 13; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36",
    ),
    "mobile",
  );
});

test("detects desktops and falls back to other", () => {
  assert.equal(
    detectDeviceType(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
    ),
    "desktop",
  );
  assert.equal(
    detectDeviceType(
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
    ),
    "desktop",
  );
  assert.equal(detectDeviceType(""), "other");
  assert.equal(detectDeviceType("CustomClient"), "other");
  assert.equal(detectDeviceType(null), "other");
});

test("detects operating systems", () => {
  assert.equal(
    detectOs(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
    ),
    "ios",
  );
  assert.equal(
    detectOs(
      "Mozilla/5.0 (Linux; Android 13; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36",
    ),
    "android",
  );
  assert.equal(
    detectOs(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
    ),
    "windows",
  );
  assert.equal(
    detectOs(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15",
    ),
    "macos",
  );
  assert.equal(
    detectOs("Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/120 Safari/537.36"),
    "chromeos",
  );
  assert.equal(
    detectOs(
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
    ),
    "linux",
  );
  assert.equal(detectOs("CustomClient"), "other");
});

test("detects browsers before their compatibility tokens", () => {
  assert.equal(
    detectBrowser(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36 Edg/120.0.0.0",
    ),
    "edge",
  );
  assert.equal(
    detectBrowser(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36 OPR/106.0.0.0",
    ),
    "opera",
  );
  assert.equal(
    detectBrowser(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0",
    ),
    "firefox",
  );
  assert.equal(
    detectBrowser(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
    ),
    "chrome",
  );
  assert.equal(
    detectBrowser(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
    ),
    "safari",
  );
  assert.equal(
    detectBrowser(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 FxiOS/120.0 Mobile/15E148 Safari/605.1.15",
    ),
    "firefox",
  );
  assert.equal(detectBrowser("CustomClient"), "other");
});

test("detectClient combines device, OS and browser with iPadOS touch points", () => {
  assert.deepEqual(
    detectClient(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15",
      5,
    ),
    { device: "tablet", os: "ios", browser: "safari" },
  );
});
