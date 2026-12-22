import { publicAccess, queryService, withHttpClient } from "@r_masseater/plover";
import { Schema } from "effect";

import { PublishedMosaic } from "#/assign-tiles/index.ts";
import { loadVisit } from "#/mosaic/visit.ts";

import { FileUnavailable } from "./file-unavailable.ts";

/** @hime5 mosaic.load-visit.visit-schema */
const VisitSchema = Schema.Struct({
  slug: Schema.String,
  seed: Schema.Int,
  choice: Schema.Array(Schema.Int),
  mosaic: PublishedMosaic,
});

/** @stability experimental */
export class LoadVisit extends queryService<LoadVisit>()({
  access: publicAccess(),
  args: { slug: Schema.String, seed: Schema.Int },
  success: VisitSchema,
  error: FileUnavailable,
  staleTime: "Infinity",
}) {}

/**
 * @hime5 mosaic.load-visit.load-visit-layer
 * @stability experimental
 */
export const loadVisitLayer = LoadVisit.toLayer(withHttpClient(loadVisit));
