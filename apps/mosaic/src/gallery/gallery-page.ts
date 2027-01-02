import { hrefOf, verbatim } from "@r_masseater/plover";
import { ButtonLink, List, PageHeader, Main } from "@r_masseater/plover/ui";
import { Array, pipe, Schema } from "effect";
import { Html } from "effect/ui/html";

import { CHARACTERS } from "#/characters/index.ts";
import { AppRoute } from "#/config/index.ts";
import { messages } from "#/messages.ts";

const CharacterLink = <Msg>({
  html,
  slug,
  name,
}: Readonly<{ html: Html.H<Msg>; slug: string; name: string }>): ReturnType<
  Html.H<Msg>["li"]["attr"]
> => {
  const route = AppRoute.Mosaic({ params: { slug }, search: {} });
  return html.li.key(slug).children(
    ButtonLink(html, {
      href: hrefOf(AppRoute, route),
      variant: "outline",
      size: "lg",
      wide: true,
    }).children(verbatim(name)),
  );
};

const characterLinks = <Msg>(html: Html.H<Msg>): readonly ReturnType<Html.H<Msg>["li"]["attr"]>[] =>
  pipe(
    CHARACTERS,
    Array.map(({ slug, name }) => CharacterLink({ html, slug, name })),
  );

const galleryView = <Msg>(html: Html.H<Msg>): ReturnType<Html.H<Msg>["main"]["attr"]> => {
  const title = messages.text("galleryTitle");
  return Main(html, { width: "sm", gap: "lg", padding: "xl" }).children(
    PageHeader(html, { title: [title] }),
    List(html.ul, { gap: "sm" }).attrs({ role: "list" }).children(characterLinks(html)),
  );
};

/** @stability experimental */
export const GalleryPage = Html.component({
  name: "GalleryPage",
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: (step) => step.model,
  view: galleryView,
});
