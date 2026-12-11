import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { findInput, findOutput, type FindOutput } from "../manifest.js";
import { searchBusinesses, type SearchOptions } from "../search.js";

/** What every operation receives besides its input. The caller picks the run folder. */
export interface OperationContext {
  runId: string;
  /** Absolute folder for this run's files. Created if missing. */
  runDir: string;
}

const RESULT_FILE = "result.json";

/**
 * Find businesses and save the result in the run folder.
 * Safe to run again with the same run id: if result.json is already there, it is returned
 * as it is (no second Google request, no second file). Same run id with a different input is an error.
 */
export async function find(
  rawInput: unknown,
  ctx: OperationContext,
  deps: { fetchPage?: SearchOptions["fetchPage"] } = {}
): Promise<FindOutput> {
  const input = findInput.parse(rawInput);
  const resultPath = join(ctx.runDir, RESULT_FILE);

  const saved = await readSaved(resultPath);
  if (saved) {
    if (JSON.stringify(saved.input) !== JSON.stringify(input)) {
      throw new Error(`Run ${ctx.runId} already has a result for a different input (${resultPath}). Use a new run id.`);
    }
    return findOutput.parse(saved.output);
  }

  const result = await searchBusinesses(input.query, input.location ?? null, {
    limit: input.limit,
    near: input.near,
    hl: input.hl,
    gl: input.gl,
    fetchPage: deps.fetchPage,
  });

  const output = findOutput.parse({
    resultPath: RESULT_FILE,
    query: result.query,
    count: result.businesses.length,
    area: result.area ?? null,
    businesses: result.businesses.map((b) => ({
      placeId: b.placeId,
      name: b.name,
      address: b.address,
      category: b.category,
      rating: b.rating,
      reviewCount: b.reviewCount,
      phone: b.phone,
      website: b.website,
    })),
  });

  // Written last, and in one move, so a half-written result.json can never be mistaken for a finished run.
  await mkdir(ctx.runDir, { recursive: true });
  const tmp = `${resultPath}.tmp-${process.pid}`;
  await writeFile(tmp, JSON.stringify({ runId: ctx.runId, input, output, result }, null, 2));
  await rename(tmp, resultPath);
  return output;
}

async function readSaved(path: string): Promise<{ input: unknown; output: unknown } | null> {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}
