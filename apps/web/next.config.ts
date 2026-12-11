import type { NextConfig } from "next";
import { createRequire } from "node:module";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { apiProxyRewrites } from "./src/shared/api/api-proxy-rewrites";
import { BUILD_EDITION, BUILD_PROFILE } from "./src/shared/composition/build-profile";

const require = createRequire(import.meta.url);
const {
  loadCatalogPackage,
  readSurfaceRegistry,
  resolveBuildProfile,
  resolveProfile,
  writeCapabilityStubs,
} = require("./scripts/lib/capability-profile.cjs");

const rootDir = dirname(fileURLToPath(import.meta.url));
const buildProfile = resolveBuildProfile(BUILD_PROFILE);
const catalogPackage = loadCatalogPackage();
const profileProjection = resolveProfile(buildProfile, {
  catalog: catalogPackage.catalog,
  manifests: catalogPackage.manifests,
  surfaces: readSurfaceRegistry(),
});
const capabilityAliases = writeCapabilityStubs(
  profileProjection,
  `${rootDir}/.capability-stubs`,
);
const turbopackCapabilityAliases = Object.fromEntries(
  Object.entries(capabilityAliases as Record<string, string>).map(
    ([barrel, file]) => [barrel, `./${relative(rootDir, file).split(sep).join("/")}`],
  ),
);

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_ALPHACI_BUILD_PROFILE: buildProfile,
    NEXT_PUBLIC_ALPHACI_EDITION: BUILD_EDITION,
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "*.googleusercontent.com" },
    ],
  },
  turbopack: {
    root: resolve(rootDir, "..", ".."),
    resolveAlias: turbopackCapabilityAliases,
  },
  webpack(config) {
    config.resolve ??= {};
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      ...capabilityAliases,
    };
    return config;
  },
  async rewrites() {
    return apiProxyRewrites(process.env.API_PROXY_TARGET);
  },
  async headers() {
    return [
      {
        source: "/:path((?!_next/).*)",
        headers: [
          { key: "Cache-Control", value: "no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
