import { publicAccess, queryService, withHttpClient } from "@r_masseater/plover";
import { Schema } from "effect";

import { Tiles } from "#/assign-tiles/index.ts";

import { FileUnavailable } from "./file-unavailable.ts";
import { jsonFile } from "./json-file.ts";

/** @stability experimental */
export const tilesFile = jsonFile({ span: "mosaic.tiles", schema: Tiles });

/** @hime5 mosaic.load-tiles.most-tiles */
const MOST_TILES = 100_000;

/** @stability experimental */
export class LoadTiles extends queryService<LoadTiles>()({
  access: publicAccess(),
  args: { path: Schema.String },
  success: Tiles,
  maxItems: MOST_TILES,
  error: FileUnavailable,
  staleTime: "Infinity",
}) {}

/**
 * @hime5 mosaic.load-tiles.load-tiles-layer
 * @stability experimental
 */
export const loadTilesLayer = LoadTiles.toLayer(
  withHttpClient(({ path }: Readonly<{ path: string }>) => tilesFile(path)),
);
