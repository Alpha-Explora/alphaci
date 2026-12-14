#!/usr/bin/env node
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { basename, dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..");
const migrationsDir = join(repoRoot, "supabase", "migrations");

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const fromIdx = args.indexOf("--from");
const from = fromIdx !== -1 ? args[fromIdx + 1] : null;

function migrationFiles(dir, relative = "") {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    const name = join(relative, entry.name);
    if (entry.isDirectory()) return migrationFiles(full, name);
    return entry.name.endsWith(".sql") ? [name] : [];
  });
}

let files = migrationFiles(migrationsDir).sort((a, b) =>
  basename(a).localeCompare(basename(b)),
);

if (from) {
  const start = files.findIndex(
    (file) =>
      file === from || file.endsWith(`/${from}`) || file.endsWith(`\\${from}`),
  );
  if (start === -1) {
    console.error(`--from ${from} is not in supabase/migrations/<owner>`);
    process.exit(1);
  }
  files = files.slice(start);
}

console.log(`${files.length} migration(s) to apply\n`);

if (dryRun) {
  files.forEach((f, i) => console.log(`  ${String(i + 1).padStart(2)}. ${f}`));
  console.log("\ndry run — nothing was applied");
  process.exit(0);
}

if (!process.env.SUPABASE_DB_URL) {
  console.log("note: SUPABASE_DB_URL not in this shell; db:apply reads .env\n");
}

let applied = 0;
for (const file of files) {
  process.stdout.write(
    `  [${String(++applied).padStart(2)}/${files.length}] ${file.replaceAll("\\", "/")} ... `,
  );
  const result = spawnSync("npm", ["run", "db:apply", "--", file], {
    cwd: repoRoot,
    encoding: "utf8",
    shell: true,
  });

  if (result.status !== 0) {
    console.log("FAILED\n");
    console.error(result.stdout || "");
    console.error(result.stderr || "");
    console.error(
      `\nStopped at ${file}. Later migrations often ALTER what this one creates,\n` +
        `so continuing would leave the schema in an unknown state. Fix the cause,\n` +
        `then resume with:\n\n  node scripts/apply-all-migrations.mjs --from ${file}\n`,
    );
    process.exit(1);
  }
  console.log("ok");
}

console.log(`\nAll ${files.length} migration(s) applied.`);
