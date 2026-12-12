/**
 * PH07 — what a deployment needs, checked rather than remembered.
 *
 *   node tooling/deploy-check.mjs
 *
 * The relay is code-complete and blocked on one thing: a Cloudflare account and two real host names. This script does not
 * deploy and never pretends to; it reads the files a deploy would use, names every `.example` host still in them, and
 * prints the exact edits and commands for the person who owns the account. Exit 1 while any placeholder remains, so a CI
 * job can keep the claim honest.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const WRANGLER = path.join(ROOT, "relay", "wrangler.toml");
const PLACEHOLDER = /\.example\b/i;

/** Every host the plugin declares, with the file that declares it. */
export function declaredHosts(root = ROOT) {
  const hosts = [];
  const providers = path.join(root, "providers");
  for (const name of fs.readdirSync(providers)) {
    const file = path.join(providers, name, "provider.json");
    if (!fs.existsSync(file)) continue;
    const provider = JSON.parse(fs.readFileSync(file, "utf8"));
    if (provider.relay?.host) hosts.push({ host: provider.relay.host, from: `providers/${name}/provider.json` });
  }
  return hosts;
}

/** Placeholders still in `wrangler.toml`: the host vars and any commented route patterns. */
export function placeholdersIn(toml) {
  return toml
    .split(/\r?\n/)
    .map((line, index) => ({ line: line.trim(), number: index + 1 }))
    .filter((entry) => PLACEHOLDER.test(entry.line));
}

const toml = fs.readFileSync(WRANGLER, "utf8");
const hosts = declaredHosts();
const placeholders = placeholdersIn(toml);
const badHosts = hosts.filter((entry) => PLACEHOLDER.test(entry.host));

console.log("PH07 deploy check — the relay is built; the account and the host names are not.\n");
console.log(`relay/wrangler.toml: ${placeholders.length} placeholder line(s)`);
for (const entry of placeholders) console.log(`  ${path.basename(WRANGLER)}:${entry.number}  ${entry.line}`);
console.log(`providers: ${hosts.length} declared host(s), ${badHosts.length} still a placeholder`);
for (const entry of hosts) console.log(`  ${PLACEHOLDER.test(entry.host) ? "placeholder" : "real       "} ${entry.host}  (${entry.from})`);

if (!placeholders.length && !badHosts.length) {
  console.log("\nEvery host is real. Deploy with:");
  console.log("  npx wrangler deploy --config relay/wrangler.toml");
  process.exit(0);
}

console.log(`
To close PH07, the owner of a Cloudflare account does this:

  1. Two host names on one zone, e.g. ambientcg-materials.example.org and ambientcg-skyboxes.example.org.
     Both routes point at this one Worker; no KV, D1 or queue is bound.
  2. Replace the three placeholders in relay/wrangler.toml: the two routes (uncomment them) and [vars] MATERIAL_HOST,
     SKY_HOST. Keep PER_MINUTE = "30".
  3. Repack with the real hosts so the plugin declares them:
       node .cache/build/chain-ambient.mjs \\
         --host ambientcg-materials.example.org --sky-host ambientcg-skyboxes.example.org --out .cache/chain
     (and the same --host for the other stores' packers).
  4. Deploy:  npx wrangler login && npx wrangler deploy --config relay/wrangler.toml
  5. Check it: curl -s https://ambientcg-materials.example.org/v1/health
     Then delete the placeholder lines and run this script again; it must exit 0.

Nothing here needs a key: the keyed stores (Pixabay, Pexels) are separate Workers whose secrets are set with
\`npx wrangler secret put PIXABAY_API_KEY\` / \`PEXELS_API_KEY\`.
`);
process.exit(1);
