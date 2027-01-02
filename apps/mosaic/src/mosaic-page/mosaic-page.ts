import { Number as Num, Option, Predicate, Schema } from "effect";
import { Html } from "effect/ui/html";

import { MosaicRoute } from "#/config/index.ts";
import { ViewerRequest } from "#/mosaic-page/view-mosaic/index.ts";
import { LoadTiles, LoadVisit } from "#/mosaic/index.ts";

import { mosaicBody } from "./mosaic-body.ts";
import { MosaicScreen } from "./mosaic-credit.ts";
import { MosaicMessage, ViewerStatus } from "./mosaic-message.ts";
import { chunkPaths, tileListPaths } from "./mosaic-state.ts";
import { NewSeed, keepSeed } from "./new-seed.ts";

/** @hime5 mosaic.mosaic-page.nothing-sent */
const NOTHING_SENT = 0;

/** @stability experimental */
export const MosaicPageNoDeps = Html.component({
  name: "MosaicPage",
  props: Schema.Struct({ route: MosaicRoute }),
  model: Schema.Struct({
    status: ViewerStatus,
    selection: Schema.Option(Schema.Int),
    arrived: Schema.Boolean,
    search: Schema.String,
    request: Schema.Option(ViewerRequest),
    requests: Schema.Int,
    restored: Schema.Int,
  }),
  message: MosaicMessage,
  queries: {
    visit: {
      queryMany: LoadVisit,
      args: ({ props }) =>
        Option.fromUndefinedOr(props.route.search.seed).pipe(
          Option.map((seed) => ({
            slug: props.route.params.slug,
            seed,
          })),
          Option.toArray,
        ),
    },
    tiles: {
      queryMany: LoadTiles,
      args: ({ model, queries }) => tileListPaths({ visits: queries.visit, search: model.search }),
    },
    chunk: {
      queryMany: LoadTiles,
      args: ({ model, queries }) =>
        chunkPaths({ visits: queries.visit, selection: model.selection }),
    },
  },
}).make({
  init: (step) => {
    const started = step.set({
      status: ViewerStatus.enums.empty,
      selection: Option.none(),
      arrived: false,
      search: "",
      request: Option.none(),
      requests: NOTHING_SENT,
      restored: NOTHING_SENT,
    });
    if (Predicate.isUndefined(step.props.route.search.seed)) {
      return started.run(NewSeed.make());
    }
    return started;
  },
  update: {
    GotSeed: (step, { seed }) => step.run(keepSeed(step.props.route, seed)),
    Viewed: (step, { status, selection, arrived }) =>
      step.evolve({ status: () => status, selection: () => selection, arrived: () => arrived }),
    Restored: (step) => step.evolve({ restored: (restored) => Num.increment(restored) }),
    Searched: (step, { query }) => step.evolve({ search: () => query }),
    ChoseHit: (step, { tile }) =>
      step.evolve({
        search: () => "",
        requests: (requests) => Num.increment(requests),
        request: () =>
          Option.some(ViewerRequest.Focus({ id: Num.increment(step.model.requests), tile })),
      }),
    ClosedTile: (step) =>
      step.evolve({
        requests: (requests) => Num.increment(requests),
        request: () =>
          Option.some(ViewerRequest.Deselect({ id: Num.increment(step.model.requests) })),
      }),
  },
  view: (html, model) => {
    const { params, search } = html.props.route;
    return MosaicScreen({
      html,
      slug: params.slug,
      seed: Option.fromUndefinedOr(search.seed),
      body: mosaicBody({ html, model, queries: html.queries }),
    });
  },
});
