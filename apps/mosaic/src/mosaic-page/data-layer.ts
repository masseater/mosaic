import { Layer } from "effect";
import { FetchHttpClient } from "effect/http";

import { loadTilesLayer, loadVisitLayer } from "#/mosaic/index.ts";

/**
 * @hime5 mosaic.mosaic-body.data-layer
 * @stability experimental
 */
export const DataLayer = Layer.mergeAll(loadVisitLayer, loadTilesLayer).pipe(
  Layer.provide(FetchHttpClient.layer),
);
