#!/usr/bin/env node
'use strict';
import { spawn } from "node:child_process";

const EDITIONS = {
  saas: {
    ALPHACI_BUILD_PROFILE: "hosted",
    ALPHACI_EDITION: "saas",
    ALPHACI_CLIENT: "",
    ALPHACI_CLIENT_CONFIG: "",
  },
  edu: {
    ALPHACI_BUILD_PROFILE: "hosted",
    ALPHACI_EDITION: "edu",
    ALPHACI_CLIENT: "",
    ALPHACI_CLIENT_CONFIG: "",
  },
  enterprise: {
    ALPHACI_BUILD_PROFILE: "enterprise",
    ALPHACI_EDITION: "enterprise",
    ALPHACI_CLIENT: "",
    ALPHACI_CLIENT_CONFIG: "",
  },
  "enterprise-client": {
    ALPHACI_BUILD_PROFILE: "enterprise",
    ALPHACI_EDITION: "enterprise",
    ALPHACI_CLIENT: "st-peter",
    ALPHACI_CLIENT_CONFIG: "",
  },
  "enterprise-internal": {
    ALPHACI_BUILD_PROFILE: "enterprise",
    ALPHACI_EDITION: "enterprise",
    ALPHACI_CLIENT: "alphaexplora-internal",
    ALPHACI_CLIENT_CONFIG: "",
  },
};

const [edition, ...command] = process.argv.slice(2);

if (edition === undefined || !Object.hasOwn(EDITIONS, edition)) {
  console.error(
    "Unknown edition " +
      JSON.stringify(edition ?? "") +
      ". Expected one of: " +
      Object.keys(EDITIONS).join(", ") +
      ".",
  );
  process.exit(2);
}

if (command.length === 0) {
  console.error(
    "No command given. Usage: node scripts/run-edition.mjs <edition> <command> [args...]",
  );
  process.exit(2);
}

const composition = EDITIONS[edition];
const shown = Object.entries(composition)
  .map(([key, value]) => key + "=" + (value === "" ? "<unset>" : value))
  .join(" ");
console.log("[run-edition] " + edition + ": " + shown);

const child = spawn(command.join(" "), {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, ...composition },
});

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 0);
});
