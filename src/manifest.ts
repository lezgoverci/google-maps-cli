// What this project can do, described for other programs (the factory, AI agents).
// Pure: only zod, no Node, so a workflow can import it. The code lives in operations/.
import { z } from "zod";

export const findInput = z
  .object({
    query: z.string().min(1).describe('What to search for, e.g. "barbershop"'),
    location: z.string().min(1).optional().describe('Place name Google resolves, e.g. "BGC" or "Seattle, WA". Give this or `near`, not both'),
    near: z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        span: z.number().positive().optional().describe("Viewport height in metres (default 5000)"),
      })
      .optional()
      .describe("Coordinates to centre the search on. Give this or `location`, not both"),
    limit: z.number().int().positive().optional().describe("Maximum businesses to return (default 20)"),
    hl: z.string().optional().describe('Interface language, e.g. "en"'),
    gl: z.string().optional().describe('Country code, e.g. "ph"'),
  })
  .refine((v) => !(v.location && v.near), { message: "Give either `location` or `near`, not both" });

const business = z.object({
  placeId: z.string().nullable(),
  name: z.string().nullable(),
  address: z.string().nullable(),
  category: z.string().nullable(),
  rating: z.number().nullable(),
  reviewCount: z.number().nullable(),
  phone: z.string().nullable(),
  website: z.string().nullable(),
});

export const findOutput = z.object({
  resultPath: z.string().describe("The full result, as JSON, relative to the run folder"),
  query: z.string(),
  count: z.number().int(),
  area: z.object({ lat: z.number(), lng: z.number() }).nullable(),
  businesses: z.array(business).describe("The businesses found, with the main fields only"),
});

export const locateInput = z.object({
  place: z.string().min(1).describe('A place name, e.g. "BGC, Taguig" or "Cagayan de Oro"'),
});

export const locateOutput = z.object({
  resultPath: z.string().describe("The full result, as JSON, relative to the run folder"),
  place: z.string(),
  found: z.boolean(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
});

export type FindInput = z.infer<typeof findInput>;
export type FindOutput = z.infer<typeof findOutput>;
export type LocateOutput = z.infer<typeof locateOutput>;

export const manifest = {
  name: "google-maps",
  operations: {
    find: {
      description: "Find businesses on Google Maps by what they are and where (name a place or give coordinates)",
      input: findInput,
      output: findOutput,
      // true only when it changes something outside this machine (deploys, emails). A search only reads.
      touchesWorld: false,
      // Running it again with the same run id gives the same result and no second file.
      retrySafe: true,
    },
    locate: {
      description: "Turn a place name into latitude and longitude",
      input: locateInput,
      output: locateOutput,
      touchesWorld: false,
      retrySafe: true,
    },
  },
} as const;
