import { pathSiteConfig } from "@r_masseater/cloudflare-site/run-tasks";
import { defineConfig, mergeConfig } from "vite-plus";

import { BASE_PATH } from "./src/config/index.ts";
import { messages } from "./src/messages.ts";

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
    run: {
      tasks: {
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
