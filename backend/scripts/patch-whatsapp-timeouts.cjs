// whatsapp-web.js 1.34.8 replaces an explicit zero with 30 seconds and
// hardcodes another 30-second wait after pairing. Honor Puppeteer's zero
// (unlimited) for both waits and propagate the original browser error.
const fs = require("node:fs");
const path = require("node:path");

const clientFile = path.join(path.dirname(require.resolve("whatsapp-web.js")), "src", "Client.js");
const original = fs.readFileSync(clientFile, "utf8");
let source = original;
for (const [before, after] of [
  ["this.options.authTimeoutMs || 30000", "this.options.authTimeoutMs ?? 30000"],
  ["{ timeout: 30000 },", "{ timeout: authTimeout },"],
  ["throw 'auth timeout';", "throw err;"],
]) {
  if (source.includes(after) && !source.includes(before)) continue;
  if (source.split(before).length !== 2) {
    throw new Error("Review the WhatsApp timeout patch against the installed Client.js");
  }
  source = source.replace(before, after);
}
if (source !== original) fs.writeFileSync(clientFile, source);
