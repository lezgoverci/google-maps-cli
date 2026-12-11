// The code behind manifest.ts. Plain functions: no workflow code, so the CLI and tests call them directly.
import { find } from "./find.js";

export { find, type OperationContext } from "./find.js";

export const operations = { find };
