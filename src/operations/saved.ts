import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const RESULT_FILE = "result.json";

/** The finished result of an earlier run in this folder, or null if there is none yet. */
export async function readSaved(runDir: string): Promise<{ input: unknown; output: unknown } | null> {
  try {
    return JSON.parse(await readFile(join(runDir, RESULT_FILE), "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

/** Written last, and in one move, so a half-written result.json can never be mistaken for a finished run. */
export async function saveResult(runDir: string, data: unknown): Promise<void> {
  await mkdir(runDir, { recursive: true });
  const path = join(runDir, RESULT_FILE);
  const tmp = `${path}.tmp-${process.pid}`;
  await writeFile(tmp, JSON.stringify(data, null, 2));
  await rename(tmp, path);
}
