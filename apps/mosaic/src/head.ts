import { verbatim } from "@r_masseater/plover";
import type { pages } from "@r_masseater/plover";
import { Array as Arr, Option, pipe } from "effect";

import { CHARACTERS } from "#/characters/index.ts";
import type { CreditsRoute, MosaicRoute } from "#/config/index.ts";
import { creditsTitle } from "#/credits/index.ts";
import { messages } from "#/messages.ts";
import { mosaicTitle } from "#/mosaic/index.ts";

type PageHead = ReturnType<ReturnType<typeof pages>["headOf"]>;

const characterName = (slug: string): string =>
  pipe(
    Arr.findFirst(CHARACTERS, (character) => character.slug === slug),
    Option.match({ onNone: () => slug, onSome: ({ name }) => name }),
  );

/** @stability experimental */
export const notFoundHead = (): PageHead => ({
  title: messages.text("notFound"),
  description: messages.text("galleryDescription"),
});

/** @stability experimental */
export const galleryHead = (): PageHead => ({
  title: messages.text("galleryTitle"),
  description: messages.text("galleryDescription"),
});

/** @stability experimental */
export const mosaicPageHead = ({ params }: typeof MosaicRoute.Type): PageHead => ({
  title: verbatim(mosaicTitle(params.slug)),
  description: messages.text("mosaicDescription", { character: characterName(params.slug) }),
});

/** @stability experimental */
export const creditsHead = ({ params }: typeof CreditsRoute.Type): PageHead => ({
  title: creditsTitle(params.slug),
  description: messages.text("creditsDescription", { mosaic: mosaicTitle(params.slug) }),
});
