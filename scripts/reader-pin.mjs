/* The bilingual reader URL carries a version stamp.
 * Pages serves versioned assets with max-age=31536000, so an unversioned
 * wl-i18n.js stays frozen at the edge and keeps loading an old English pack.
 * Stamping the URL with the first ten hex digits of the reader's sha256 moves
 * it whenever the reader changes. Generators and apply-i18n.mjs both use this. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const readerStamp = crypto
  .createHash("sha256")
  .update(fs.readFileSync(path.join(ROOT, "wl-i18n.js")))
  .digest("hex")
  .slice(0, 10);
