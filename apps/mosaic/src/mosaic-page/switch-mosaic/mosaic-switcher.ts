import { hrefOf } from "@r_masseater/plover";
import { Link, List, Overlay, Scroller, Surface, Text } from "@r_masseater/plover/ui";
import { Array, Effect, pipe } from "effect";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";

import { CHARACTERS } from "#/characters/index.ts";
import { AppRoute } from "#/config/index.ts";

/** @hime5 mosaic.mosaic-switcher.nearest */
const NEAREST: ScrollIntoViewOptions = { block: "nearest", inline: "center" };

const RevealCurrent = Mount.make("RevealCurrent", {}, (link: HTMLAnchorElement) =>
  Effect.sync(() => {
    link.scrollIntoView(NEAREST);
    return Component.noop;
  }),
);

const SwitcherLink = <Msg>({
  html,
  slug,
  current,
}: Readonly<{ html: Html.H<Msg>; slug: string; current: boolean }>): ReturnType<
  Html.H<Msg>["li"]["attr"]
> => {
  const link = Link(html, {
    href: hrefOf(AppRoute, AppRoute.Mosaic({ params: { slug }, search: {} })),
  });
  if (current) {
    return html.li
      .key(slug)
      .children(
        Text(link, { bold: true })
          .attr("aria-current", "page")
          .onMount(RevealCurrent())
          .children(slug),
      );
  }
  return html.li.key(slug).children(Text(link, { quiet: true }).children(slug));
};

/** @stability experimental */
export const MosaicSwitcher = <Msg>({
  html,
  slug,
}: Readonly<{ html: Html.H<Msg>; slug: string }>): ReturnType<Html.H<Msg>["nav"]["attr"]> => {
  const scroller = Scroller(Surface(html.nav, { padding: "sm" }), { maxHeight: "xs" });
  const links = pipe(
    CHARACTERS,
    Array.map((character) =>
      SwitcherLink({ html, slug: character.slug, current: character.slug === slug }),
    ),
  );
  return Text(Overlay(scroller, { at: "bottom-end" }), { size: "xs", align: "end" }).children(
    List(html.ul, { gap: "xs" }).children(links),
  );
};
