import { locateInput, locateOutput, type LocateOutput } from "../manifest.js";
import { geocodeLocation } from "../geocode.js";
import { readSaved, RESULT_FILE, saveResult } from "./saved.js";
import type { OperationContext } from "./find.js";

/** Turn a place name into coordinates (OpenStreetMap Nominatim). Same run-folder rules as find. */
export async function locate(
  rawInput: unknown,
  ctx: OperationContext,
  deps: { geocode?: typeof geocodeLocation } = {}
): Promise<LocateOutput> {
  const input = locateInput.parse(rawInput);

  const saved = await readSaved(ctx.runDir);
  if (saved) {
    if (JSON.stringify(saved.input) !== JSON.stringify(input)) {
      throw new Error(`Run ${ctx.runId} already has a result for a different input (${ctx.runDir}). Use a new run id.`);
    }
    return locateOutput.parse(saved.output);
  }

  const coords = await (deps.geocode ?? geocodeLocation)(input.place);
  const output = locateOutput.parse({
    resultPath: RESULT_FILE,
    place: input.place,
    found: coords !== null,
    lat: coords ? coords[0] : null,
    lng: coords ? coords[1] : null,
  });
  await saveResult(ctx.runDir, { runId: ctx.runId, input, output });
  return output;
}
