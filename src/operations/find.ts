import { findInput, findOutput, type FindOutput } from "../manifest.js";
import { searchBusinesses, type SearchOptions } from "../search.js";
import { readSaved, RESULT_FILE, saveResult } from "./saved.js";

/** What every operation receives besides its input. The caller picks the run folder. */
export interface OperationContext {
  runId: string;
  /** Absolute folder for this run's files. Created if missing. */
  runDir: string;
}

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
  const saved = await readSaved(ctx.runDir);
  if (saved) {
    if (JSON.stringify(saved.input) !== JSON.stringify(input)) {
      throw new Error(`Run ${ctx.runId} already has a result for a different input (${ctx.runDir}). Use a new run id.`);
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

  await saveResult(ctx.runDir, { runId: ctx.runId, input, output, result });
  return output;
}
