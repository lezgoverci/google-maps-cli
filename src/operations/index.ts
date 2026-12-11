// The code behind manifest.ts. Plain functions: no workflow code, so the CLI and tests call them directly.
import { find } from "./find.js";
import { locate } from "./locate.js";

export { find, type OperationContext } from "./find.js";
export { locate } from "./locate.js";

export const operations = { find, locate };
