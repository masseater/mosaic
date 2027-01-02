import { Array as Arr, Option, pipe } from "effect";
import type { HtmlHead } from "effect/ui/html";

import { CHARACTERS } from "#/characters/index.ts";
import { AppRoute } from "#/config/index.ts";
import type { AppRouteType } from "#/config/index.ts";
import { cardHead, mosaicHead } from "#/mosaic-page/index.ts";

/** @hime5 mosaic.head.cover */
const cover = pipe(
  Arr.head(CHARACTERS),
  Option.match({
    onNone: (): readonly HtmlHead.Entry[] => [],
    onSome: ({ slug }) => cardHead(slug),
  }),
);

/** @stability experimental */
export const cardOf = (route: AppRouteType): readonly HtmlHead.Entry[] =>
  AppRoute.match(route, {
    Gallery: () => cover,
    Mosaic: ({ params }) => mosaicHead(params.slug),
    Credits: ({ params }) => cardHead(params.slug),
    Unknown: (): readonly HtmlHead.Entry[] => [],
  });
