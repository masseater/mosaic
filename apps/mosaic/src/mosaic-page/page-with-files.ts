import { Component } from "effect/ui";

import { DataLayer } from "./data-layer.ts";
import { MosaicPageNoDeps } from "./mosaic-page.ts";

/** @stability experimental */
export const MosaicPage = MosaicPageNoDeps.pipe(Component.provide(DataLayer, { server: false }));
