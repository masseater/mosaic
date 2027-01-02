import { hrefOf } from "@r_masseater/plover";
import { Array as Arr, Effect, Schema, pipe } from "effect";
import { Route } from "effect/ui";

import { CHARACTERS } from "#/characters/index.ts";

/** @hime5 mosaic.routes.default-seed */
const DEFAULT_SEED = 0;

/** @hime5 mosaic.routes.slugs */
const SLUGS = pipe(
  CHARACTERS,
  Arr.map(({ slug }) => slug),
);

/** @hime5 mosaic.routes.slug */
const Slug = { slug: Schema.Literals(SLUGS) };

/** @hime5 mosaic.routes.zero-seed */
const zeroSeed = Effect.succeed(DEFAULT_SEED);
/** @hime5 mosaic.routes.seed-or-zero */
const SeedOrZero = Schema.Int.pipe(Schema.withDecodingDefaultKey(zeroSeed));

/**
 * @hime5 mosaic.routes.app-route
 * @stability experimental
 */
export const AppRoute = Route.union({
  Gallery: Route.make("/"),
  Credits: Route.make("/:slug/credits", {
    params: Slug,
    search: {
      seed: SeedOrZero,
    },
  }),
  Mosaic: Route.make("/:slug", { params: Slug, search: { seed: Schema.optional(Schema.Int) } }),
  Unknown: Route.make("/*"),
});

/** @stability experimental */
export type AppRouteType = typeof AppRoute.Type;

/**
 * @hime5 mosaic.routes.mosaic-route
 * @stability experimental
 */
export const MosaicRoute = AppRoute.subset(["Mosaic"]);

/**
 * @hime5 mosaic.routes.credits-route
 * @stability experimental
 */
export const CreditsRoute = AppRoute.subset(["Credits"]);

/**
 * @hime5 mosaic.routes.prerendered
 * @stability experimental
 */
export const PRERENDERED = [
  "/" as const,
  ...pipe(
    SLUGS,
    Arr.flatMap((slug) => [
      hrefOf(AppRoute, AppRoute.Mosaic({ params: { slug }, search: {} })),
      hrefOf(AppRoute, AppRoute.Credits({ params: { slug }, search: {} })),
    ]),
  ),
];
