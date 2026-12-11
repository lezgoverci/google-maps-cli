import { describe, it, expect } from "vitest";
import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { operations } from "../src/operations/index.js";
import { manifest } from "../src/manifest.js";

function fakeGeocoder(answer: [number, number] | null = [8.48, 124.65]) {
  let calls = 0;
  return {
    get calls() {
      return calls;
    },
    geocode: async () => {
      calls++;
      return answer;
    },
  };
}

const newRun = async () => ({ runId: "run-1", runDir: await mkdtemp(join(tmpdir(), "gmaps-locate-")) });

describe("locate operation", () => {
  it("returns coordinates and writes result.json", async () => {
    const geo = fakeGeocoder();
    const ctx = await newRun();
    const out = await operations.locate({ place: "Cagayan de Oro" }, ctx, geo);
    expect(out).toEqual({ resultPath: "result.json", place: "Cagayan de Oro", found: true, lat: 8.48, lng: 124.65 });
    const saved = JSON.parse(await readFile(join(ctx.runDir, "result.json"), "utf8"));
    expect(saved.output).toEqual(out);
  });

  it("reports an unknown place as found: false, not an error", async () => {
    const ctx = await newRun();
    const out = await operations.locate({ place: "Nowhere" }, ctx, fakeGeocoder(null));
    expect(out).toMatchObject({ found: false, lat: null, lng: null });
  });

  it("run again with the same run id: same answer, one lookup, one file", async () => {
    const geo = fakeGeocoder();
    const ctx = await newRun();
    const first = await operations.locate({ place: "BGC" }, ctx, geo);
    const second = await operations.locate({ place: "BGC" }, ctx, geo);
    expect(second).toEqual(first);
    expect(geo.calls).toBe(1);
    expect(await readdir(ctx.runDir)).toEqual(["result.json"]);
  });

  it("rejects an empty place before any lookup", async () => {
    const geo = fakeGeocoder();
    await expect(operations.locate({ place: "" }, await newRun(), geo)).rejects.toThrow();
    expect(geo.calls).toBe(0);
  });

  it("is in the manifest", () => {
    expect(Object.keys(manifest.operations)).toEqual(["find", "locate"]);
  });
});
