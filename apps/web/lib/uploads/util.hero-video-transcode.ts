import { spawn } from "node:child_process";
import { once } from "node:events";
import { createWriteStream } from "node:fs";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { finished } from "node:stream/promises";

import type { Body } from "files-sdk";

import {
  MAX_HERO_VIDEO_DURATION_SECONDS,
  MAX_HERO_VIDEO_OUTPUT_SIZE,
  MAX_HERO_VIDEO_SIZE,
} from "@louez/validations";

import {
  HERO_VIDEO_DURATION_TOLERANCE_SECONDS,
  HERO_VIDEO_MAX_FPS,
  HERO_VIDEO_PROBE_TIMEOUT_MS,
  HERO_VIDEO_TRANSCODE_LADDER,
  HERO_VIDEO_TRANSCODE_SAFETY_BYTES,
  HERO_VIDEO_TRANSCODE_TIMEOUT_MS,
  type HeroVideoTranscodeStep,
} from "./hero-video.constants";
import { HERO_VIDEO_ERROR_CODES, type HeroVideoErrorCode } from "./hero-video-upload";

const MAX_PROCESS_OUTPUT_CHARS = 64 * 1024;

type ProcessFailureKind = "unavailable" | "failed" | "timeout";

class ProcessError extends Error {
  constructor(
    readonly kind: ProcessFailureKind,
    message: string,
  ) {
    super(message);
    this.name = "ProcessError";
  }
}

interface ProcessResult {
  exitCode: number | null;
  stderr: string;
  stdout: string;
}

export class HeroVideoTranscodeError extends Error {
  constructor(
    readonly code: HeroVideoErrorCode,
    readonly detail: string,
  ) {
    super(code);
    this.name = "HeroVideoTranscodeError";
  }
}

const appendOutput = (current: string, chunk: Buffer): string => {
  if (current.length >= MAX_PROCESS_OUTPUT_CHARS) return current;
  return `${current}${chunk.toString("utf8")}`.slice(0, MAX_PROCESS_OUTPUT_CHARS);
};

/**
 * Runs a binary with a hard timeout. Never invokes a shell: the filter graph
 * and paths are passed as individual argv entries.
 */
const runProcess = (
  command: string,
  args: readonly string[],
  timeoutMs: number,
): Promise<ProcessResult> =>
  new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;

    const child = spawn(command, [...args], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });

    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      callback();
    };

    child.stdout?.on("data", (chunk: Buffer) => {
      stdout = appendOutput(stdout, chunk);
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr = appendOutput(stderr, chunk);
    });

    child.once("error", (error: Error & { code?: string }) => {
      finish(() => {
        reject(
          new ProcessError(
            error.code === "ENOENT" ? "unavailable" : "failed",
            error.message,
          ),
        );
      });
    });

    child.once("close", (exitCode) => {
      finish(() => {
        if (timedOut) {
          reject(new ProcessError("timeout", `${command} timed out after ${timeoutMs}ms`));
          return;
        }
        resolve({ exitCode, stderr, stdout });
      });
    });
  });

const isReadableStream = (value: unknown): value is ReadableStream<Uint8Array> =>
  typeof value === "object" &&
  value !== null &&
  "getReader" in value &&
  typeof value.getReader === "function";

const assertSourceSize = (size: number): void => {
  if (size > MAX_HERO_VIDEO_SIZE) {
    throw new HeroVideoTranscodeError(
      HERO_VIDEO_ERROR_CODES.tooLarge,
      `Uploaded video is ${size} bytes (max ${MAX_HERO_VIDEO_SIZE})`,
    );
  }
};

const writeReadableStreamToFile = async (
  stream: ReadableStream<Uint8Array>,
  filePath: string,
): Promise<void> => {
  const writer = createWriteStream(filePath);
  const reader = stream.getReader();
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_HERO_VIDEO_SIZE) {
        await reader.cancel().catch(() => undefined);
        assertSourceSize(totalBytes);
      }
      if (!writer.write(value)) {
        await once(writer, "drain");
      }
    }
    writer.end();
    await finished(writer);
  } catch (error) {
    writer.destroy();
    throw error;
  } finally {
    reader.releaseLock();
  }
};

const writeBodyToFile = async (body: Body, filePath: string): Promise<void> => {
  if (isReadableStream(body)) {
    await writeReadableStreamToFile(body, filePath);
    return;
  }
  if (typeof body === "string") {
    assertSourceSize(Buffer.byteLength(body));
    await writeFile(filePath, body, "utf8");
    return;
  }
  if (body instanceof Blob) {
    assertSourceSize(body.size);
    await writeFile(filePath, new Uint8Array(await body.arrayBuffer()));
    return;
  }
  if (body instanceof ArrayBuffer) {
    assertSourceSize(body.byteLength);
    await writeFile(filePath, new Uint8Array(body));
    return;
  }
  if (body instanceof Uint8Array) {
    assertSourceSize(body.byteLength);
    await writeFile(filePath, body);
    return;
  }
  if (ArrayBuffer.isView(body)) {
    assertSourceSize(body.byteLength);
    await writeFile(filePath, new Uint8Array(body.buffer, body.byteOffset, body.byteLength));
    return;
  }
  throw new HeroVideoTranscodeError(
    HERO_VIDEO_ERROR_CODES.transcodeFailed,
    "Unsupported upload body type",
  );
};

/** Returns the clip duration in seconds, or `null` when ffprobe cannot answer. */
const readDurationSeconds = async (inputPath: string): Promise<number | null> => {
  try {
    const result = await runProcess(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        inputPath,
      ],
      HERO_VIDEO_PROBE_TIMEOUT_MS,
    );
    if (result.exitCode !== 0) return null;
    const duration = Number.parseFloat(result.stdout.trim());
    return Number.isFinite(duration) && duration > 0 ? duration : null;
  } catch {
    // ffprobe is optional; encoding can still run and the output budget still applies.
    return null;
  }
};

const runFfmpeg = async (args: readonly string[]): Promise<void> => {
  let result: ProcessResult;
  try {
    result = await runProcess("ffmpeg", args, HERO_VIDEO_TRANSCODE_TIMEOUT_MS);
  } catch (error) {
    if (error instanceof ProcessError) {
      const code =
        error.kind === "unavailable"
          ? HERO_VIDEO_ERROR_CODES.transcodeUnavailable
          : HERO_VIDEO_ERROR_CODES.transcodeFailed;
      throw new HeroVideoTranscodeError(code, error.message);
    }
    throw error;
  }
  if (result.exitCode !== 0) {
    throw new HeroVideoTranscodeError(
      HERO_VIDEO_ERROR_CODES.transcodeFailed,
      result.stderr.trim() || `ffmpeg exited with code ${result.exitCode ?? "unknown"}`,
    );
  }
};

const buildFfmpegArgs = (
  inputPath: string,
  outputPath: string,
  step: HeroVideoTranscodeStep,
): string[] => [
  "-hide_banner",
  "-loglevel",
  "error",
  "-y",
  "-i",
  inputPath,
  "-vf",
  `scale='min(${step.maxWidth},iw)':-2`,
  "-r",
  String(HERO_VIDEO_MAX_FPS),
  "-c:v",
  "libx264",
  "-preset",
  "medium",
  "-crf",
  String(step.crf),
  "-profile:v",
  "main",
  "-pix_fmt",
  "yuv420p",
  "-an",
  "-map_metadata",
  "-1",
  "-movflags",
  "+faststart",
  "-fs",
  String(HERO_VIDEO_TRANSCODE_SAFETY_BYTES),
  outputPath,
];

const isMp4Bytes = (bytes: Uint8Array): boolean => {
  // ISO Base Media File Format: a box size followed by the "ftyp" brand box.
  if (bytes.byteLength < 12) return false;
  return (
    bytes[4] === 0x66 && // f
    bytes[5] === 0x74 && // t
    bytes[6] === 0x79 && // y
    bytes[7] === 0x70 // p
  );
};

const removeWorkDir = async (workDir: string): Promise<void> => {
  await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
};

/**
 * Transcodes a hero video upload to a small, web-optimized MP4.
 *
 * The original bytes are written to a per-upload temp directory, encoded with
 * ffmpeg's quality-first ladder, and only the accepted output is returned so
 * the upload pipeline never stores the original. Missing ffmpeg surfaces as
 * `videoTranscodeUnavailable`; a clip that cannot fit the output budget after
 * the full ladder surfaces as `videoTranscodeTooLarge`.
 */
export const transcodeHeroVideo = async (body: Body): Promise<Uint8Array> => {
  const workDir = await mkdtemp(join(tmpdir(), "louez-hero-video-"));
  const inputPath = join(workDir, "input.mp4");
  const outputPath = join(workDir, "output.mp4");

  try {
    await writeBodyToFile(body, inputPath);

    const inputSize = await stat(inputPath).then((value) => value.size);
    if (inputSize < 1) {
      throw new HeroVideoTranscodeError(
        HERO_VIDEO_ERROR_CODES.transcodeFailed,
        "Uploaded video is empty",
      );
    }
    assertSourceSize(inputSize);

    const duration = await readDurationSeconds(inputPath);
    if (
      duration !== null &&
      duration > MAX_HERO_VIDEO_DURATION_SECONDS + HERO_VIDEO_DURATION_TOLERANCE_SECONDS
    ) {
      throw new HeroVideoTranscodeError(
        HERO_VIDEO_ERROR_CODES.tooLong,
        `Video is ${duration.toFixed(1)}s (max ${MAX_HERO_VIDEO_DURATION_SECONDS}s)`,
      );
    }

    for (const step of HERO_VIDEO_TRANSCODE_LADDER) {
      await runFfmpeg(buildFfmpegArgs(inputPath, outputPath, step));

      const outputSize = await stat(outputPath)
        .then((value) => value.size)
        .catch(() => 0);
      if (outputSize < 1) {
        throw new HeroVideoTranscodeError(
          HERO_VIDEO_ERROR_CODES.transcodeFailed,
          "ffmpeg produced no output",
        );
      }
      if (outputSize > MAX_HERO_VIDEO_OUTPUT_SIZE) {
        continue;
      }

      const output = await readFile(outputPath);
      if (!isMp4Bytes(output)) {
        throw new HeroVideoTranscodeError(
          HERO_VIDEO_ERROR_CODES.transcodeFailed,
          "ffmpeg output is not an MP4",
        );
      }
      return output;
    }

    throw new HeroVideoTranscodeError(
      HERO_VIDEO_ERROR_CODES.transcodeTooLarge,
      `Output exceeds ${MAX_HERO_VIDEO_OUTPUT_SIZE} bytes after the full encode ladder`,
    );
  } finally {
    await removeWorkDir(workDir);
  }
};
