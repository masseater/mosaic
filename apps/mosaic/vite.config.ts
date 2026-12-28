import { pathSiteConfig } from "@r_masseater/cloudflare-site/path-site-config";
import { cargoInputs } from "@r_masseater/msch/cargo-inputs";
import { defineConfig, mergeConfig } from "vite-plus";

import { BASE_PATH } from "./src/config/index.ts";
import { messages } from "./src/messages.ts";

/** @hime5 mosaic.vite.config.cache */
const cache = {
  input: [
    ...(await cargoInputs({ directory: `${import.meta.dirname}/crate` })),
    {
      pattern: "apps/mosaic/src/characters/characters.json",
      base: "workspace" as const,
    },
    { pattern: "apps/mosaic/crate/blood/**", base: "workspace" as const },
  ],
  output: [],
};

export default mergeConfig(
  pathSiteConfig({
    basePath: BASE_PATH,
    card: {
      name: messages.text("galleryTitle"),
      description: messages.text("galleryDescription"),
      face: "sans",
    },
  }),
  defineConfig({
    msch: {
      devDependencies: {
        "Browsers are auto-instrumented only by the official OpenTelemetry Browser SDK, which plover lists as peers":
          {
            use: ["instrumentation"],
          },
        "alchemy bundles Workers without Vite, so workerStarts runs each bundle in Miniflare to catch a Worker that throws while loading before it is deployed":
          { dependencies: ["miniflare"] },
      },
    },
    run: {
      tasks: {
        characters: { command: "node bin/characters.ts", cache: false },
        tool: { command: "cargo build --release --locked -p mosaic", cache: false },
        character: { command: "node bin/character.ts", cache: false },
        "cargo-test": {
          command: "(cd crate/blood && blood test) && cargo nextest run -p mosaic --no-tests=pass",
          cache,
        },
        live: { command: "node bin/live.ts", cache: false },
        "deploy:production": { command: [], dependsOn: ["live"] },
        "deploy:character": {
          command: "ALCHEMY_STAGE=$CHARACTER alchemy deploy alchemy.files.ts --yes",
          cache: false,
        },
      },
    },
    test: { pool: "threads" },
  }),
);
