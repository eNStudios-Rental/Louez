/**
 * Generates the static country flag assets served from /flags/{KEY}.svg.
 *
 * Sources:
 *   1. The legacy inline SVG data table in packages/ui/src/icons/icon.flags.tsx
 *      (rectangleFlagSources), while it is still present.
 *   2. The already generated files in apps/web/public/flags, so running the
 *      script after the inline table is removed is a safe no-op.
 *   3. The country-flag-icons 3x2 SVG files for the keys that were previously
 *      supplied by react-phone-number-input/flags. Underscore subdivision keys
 *      map to their hyphenated country-flag-icons file name.
 *
 * Run with: node apps/web/scripts/generate-flags.mjs
 */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(webDir, "..", "..");
const legacySourcePath = path.join(repoRoot, "packages", "ui", "src", "icons", "icon.flags.tsx");
const flagsDir = path.join(webDir, "public", "flags");

/** Every key the previous `flags` object exposed (uppercase, hyphen and underscore variants). */
const EXPECTED_FLAG_KEYS =
  "AC AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BQ-SA BQ-SE BQ_BO BQ_SA BQ_SE BR BS BT BV BW BY BZ CA CA-BC CC CD CF CG CH CI CK CL CL-EI CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EA-ML EC EC-W EE EG EH ER ES ES-BV ES-CE ES-IB ES_CT ET EU FI FJ FK FL-BR FM FO FR FR-COR GA GB GB-ORK GB-SCT GB-WLS GB_ENG GB_NIR GB_SCT GB_WLS GD GE GE-AB GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU IC ID IE IL IM IN IO IQ IR IS IT IT-82 IT-88 JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD MD-SN ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PT-20 PT-30 PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TA TB TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM UN US US-HI US-MP UY UZ VA VC VE VG VI VN VU WF WS XA XC XK XO XS YE YT ZA ZM ZW".split(
    " ",
  );

const normalizeSvg = (svg) => `${svg.trim()}\n`;

function readLegacyRectangleFlags() {
  const sources = new Map();
  if (!existsSync(legacySourcePath)) return sources;

  const source = readFileSync(legacySourcePath, "utf8");
  const start = source.indexOf("const rectangleFlagSources = {");
  if (start === -1) return sources;
  const end = source.indexOf("} as const;", start);
  if (end === -1) return sources;

  const body = source.slice(start, end);
  const regex =
    /^\s*"?([A-Z][A-Z0-9-]*)"?:\s*"data:image\/svg\+xml;base64,([^"]+)"/gm;
  let match;
  while ((match = regex.exec(body))) {
    const [, key, base64] = match;
    sources.set(key, Buffer.from(base64, "base64").toString("utf8"));
  }
  return sources;
}

function findCountryFlagIconsDir() {
  const direct = path.join(repoRoot, "node_modules", "country-flag-icons", "3x2");
  if (existsSync(direct)) return direct;

  const pnpmDir = path.join(repoRoot, "node_modules", ".pnpm");
  if (!existsSync(pnpmDir)) return null;
  const packageDir = readdirSync(pnpmDir).find((entry) =>
    entry.startsWith("country-flag-icons@"),
  );
  if (!packageDir) return null;
  const candidate = path.join(
    pnpmDir,
    packageDir,
    "node_modules",
    "country-flag-icons",
    "3x2",
  );
  return existsSync(candidate) ? candidate : null;
}

function readFallbackFlags() {
  const sources = new Map();
  const dir = findCountryFlagIconsDir();
  if (!dir) return sources;

  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".svg")) continue;
    const baseName = file.slice(0, -4);
    const svg = readFileSync(path.join(dir, file), "utf8");
    sources.set(baseName, svg);
    if (baseName.includes("-")) {
      sources.set(baseName.replace(/-/g, "_"), svg);
    }
  }
  return sources;
}

function main() {
  const legacy = readLegacyRectangleFlags();
  const fallback = readFallbackFlags();
  mkdirSync(flagsDir, { recursive: true });

  const existingNames = new Set(
    readdirSync(flagsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".svg"))
      .map((entry) => entry.name.slice(0, -4)),
  );

  const missing = [];
  let written = 0;
  let unchanged = 0;

  for (const key of EXPECTED_FLAG_KEYS) {
    const filePath = path.join(flagsDir, `${key}.svg`);
    const current = existsSync(filePath) ? readFileSync(filePath, "utf8") : null;
    const svg = legacy.get(key) ?? current ?? fallback.get(key);
    if (!svg) {
      missing.push(key);
      continue;
    }

    const normalized = normalizeSvg(svg);
    if (current !== normalized) {
      writeFileSync(filePath, normalized);
      written += 1;
    } else {
      unchanged += 1;
    }
  }

  if (missing.length > 0) {
    throw new Error(`Missing flag sources for: ${missing.join(", ")}`);
  }

  const expected = new Set(EXPECTED_FLAG_KEYS);
  let removed = 0;
  for (const name of existingNames) {
    if (!expected.has(name)) {
      rmSync(path.join(flagsDir, `${name}.svg`));
      removed += 1;
    }
  }

  console.log(
    `Flags: ${EXPECTED_FLAG_KEYS.length} expected, ${written} written, ${unchanged} unchanged, ${removed} removed.`,
  );
}

main();
