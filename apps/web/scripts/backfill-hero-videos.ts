import "./load-dotenv";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";

import { MAX_HERO_VIDEO_OUTPUT_SIZE, getStorageRelativePath, isValidHeroVideoUrl } from "@louez/validations";

import { transcodeHeroVideo } from "../lib/uploads/util.hero-video-transcode";

const describeError = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : "Unknown error";
};

const flagValue = (args: readonly string[], flag: string): string | undefined => {
  const index = args.indexOf(flag);
  return index === -1 ? undefined : args[index + 1];
};

/**
 * Backfills existing hero videos through the same quality-first transcode
 * ladder as new uploads. Dry-run by default; pass `--apply` to transcode,
 * store a new immutable key, point the store theme at it, and delete the old
 * object. Run from `apps/web` (no package.json entry by design):
 *
 *   pnpm --filter @louez/web exec node --import tsx scripts/backfill-hero-videos.ts [--slug <slug> | --store-id <id>] [--apply]
 */
async function main(): Promise<number> {
  const args = process.argv.slice(2).filter((arg) => arg !== "--");
  const apply = args.includes("--apply");
  const slug = flagValue(args, "--slug");
  const storeId = flagValue(args, "--store-id");

  const [{ db, stores }, { env }] = await Promise.all([import("@louez/db"), import("../env")]);

  const client = new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    },
    forcePathStyle: true,
  });

  const filters = [
    ...(storeId ? [eq(stores.id, storeId)] : []),
    ...(slug ? [eq(stores.slug, slug)] : []),
  ];
  const selection = db.select({ id: stores.id, slug: stores.slug, theme: stores.theme }).from(stores);
  const rows =
    filters.length === 0
      ? await selection
      : filters.length === 1
        ? await selection.where(filters[0])
        : await selection.where(and(...filters));

  const proxied = env.S3_PUBLIC_URL.startsWith("/");
  const publicBase = env.S3_PUBLIC_URL.replace(/\/+$/, "");
  let failures = 0;

  for (const row of rows) {
    try {
      const theme = row.theme;
      const url = theme?.heroFileVideoUrl;
      if (!theme || !url || !isValidHeroVideoUrl(url)) continue;

      const key = getStorageRelativePath(url);
      if (!key || !key.startsWith(`${row.id}/logo/hero-video/`)) {
        console.log(
          JSON.stringify({
            storeId: row.id,
            slug: row.slug,
            url,
            status: "skipped-unexpected-key",
          }),
        );
        continue;
      }

      const head = await client.send(
        new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: key }),
      );
      const size = head.ContentLength ?? 0;
      if (size <= MAX_HERO_VIDEO_OUTPUT_SIZE) {
        console.log(JSON.stringify({ storeId: row.id, slug: row.slug, key, size, status: "within-budget" }));
        continue;
      }

      if (!apply) {
        console.log(
          JSON.stringify({
            storeId: row.id,
            slug: row.slug,
            key,
            size,
            budget: MAX_HERO_VIDEO_OUTPUT_SIZE,
            status: "would-reprocess",
          }),
        );
        continue;
      }

      const object = await client.send(
        new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }),
      );
      if (!object.Body) throw new Error("stored hero video returned no body");

      const source = await object.Body.transformToByteArray();
      const output = await transcodeHeroVideo(source);
      const newKey = `${row.id}/logo/hero-video/hero-${nanoid(12)}.mp4`;
      const newUrl = `${publicBase}/${newKey}`;

      await client.send(
        new PutObjectCommand({
          Bucket: env.S3_BUCKET,
          Key: newKey,
          Body: output,
          ContentType: "video/mp4",
          CacheControl: "public, max-age=31536000, immutable",
          ...(proxied ? {} : { ACL: "public-read" as const }),
        }),
      );

      await db
        .update(stores)
        .set({ theme: { ...theme, heroFileVideoUrl: newUrl } })
        .where(eq(stores.id, row.id));

      await client
        .send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }))
        .catch((error: unknown) => {
          console.warn(
            JSON.stringify({
              storeId: row.id,
              slug: row.slug,
              oldKey: key,
              status: "old-key-delete-failed",
              message: describeError(error),
            }),
          );
        });

      console.log(
        JSON.stringify({
          storeId: row.id,
          slug: row.slug,
          oldKey: key,
          oldSize: size,
          newKey,
          newUrl,
          newSize: output.byteLength,
          status: "reprocessed",
        }),
      );
    } catch (error: unknown) {
      failures += 1;
      console.error(
        JSON.stringify({
          storeId: row.id,
          slug: row.slug,
          status: "error",
          message: describeError(error),
        }),
      );
    }
  }

  return failures > 0 ? 1 : 0;
}

main()
  .then((code) => {
    // The shared DB pool keeps the event loop alive after the backfill completes.
    process.exit(code);
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
