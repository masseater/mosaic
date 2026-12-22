import { Heading, Link, Main } from "@r_masseater/plover/ui";
import type { Html } from "effect/ui/html";

import { AppRoute } from "#/config/index.ts";
import { messages } from "#/messages.ts";

/** @stability experimental */
export const NotFoundPage = <Msg>(html: Html.H<Msg>): ReturnType<Html.H<Msg>["main"]["attr"]> => {
  const back = Link(html, { href: AppRoute.print(AppRoute.Gallery()) });
  return Main(html, { width: "sm", gap: "lg", padding: "xl" }).children(
    Heading(html, { level: 1 }).children(messages.text("notFound")),
    back.children(messages.text("backToList")),
  );
};
