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
        "daily:items": { command: "node bin/items.ts", cache: false },
        character: {
          command: ["cargo build --release --locked -p mosaic", "node bin/character.ts"],
          cache: false,
        },
        daily: { command: [], dependsOn: ["character"] },
        "daily:persist": { command: [], cache: false },
        "daily:deploy": { command: [], dependsOn: ["deploy:mosaic-files"] },
        "cargo-test": { command: "cargo test -p mosaic", cache },
        live: { command: "node bin/live.ts", cache: false },
        "deploy:production": { command: [], dependsOn: ["live"] },
        "daily:after": { command: [], dependsOn: ["deploy:production"] },
        "deploy:mosaic-files": {
          command: "ALCHEMY_STAGE=$ITEM alchemy deploy alchemy.files.ts --yes",
          cache: false,
        },
      },
    },
    test: { pool: "threads" },
  }),
);
