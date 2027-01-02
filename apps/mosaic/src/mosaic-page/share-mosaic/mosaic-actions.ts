import { hrefOf } from "@r_masseater/plover";
import { ButtonLink, Cluster } from "@r_masseater/plover/ui";
import { Array, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { AppRoute } from "#/config/index.ts";
import { messages } from "#/messages.ts";
import { BrandIcon } from "#/ui/index.ts";

import { SHARE_TARGETS, shareText } from "./share.ts";

/** @stability experimental */
export const MosaicActions = <Msg>({
  html,
  slug,
  seed,
}: Readonly<{ html: Html.H<Msg>; slug: string; seed: number }>): ReturnType<
  Html.H<Msg>["div"]["attr"]
> => {
  const text = shareText({ slug, seed });
  const shares = pipe(
    SHARE_TARGETS,
    Array.map((target) => {
      const icon = BrandIcon({ html, path: target.path, fill: "currentColor" });
      return ButtonLink(html, {
        href: target.href(text),
        external: true,
        variant: "outline",
        size: "icon",
      })
        .key(target.name)
        .attrs({
          "aria-label": messages.text("shareOn", { service: target.name }),
        })
        .children(icon);
    }),
  );
  const again = hrefOf(AppRoute, AppRoute.Mosaic({ params: { slug }, search: {} }));
  return Cluster(html.div, { gap: "sm", nowrap: true }).children(
    shares,
    ButtonLink(html, { href: again, variant: "outline" }).children(messages.text("regenerate")),
  );
};
