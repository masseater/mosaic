import { Icon } from "@r_masseater/plover/ui";
import { Option, Record } from "effect";
import type { Html } from "effect/ui/html";
import { siNiconico, siYoutube } from "simple-icons";
import type { SimpleIcon } from "simple-icons";

type IconSize = NonNullable<Parameters<typeof Icon>[1]["size"]>;

/** @hime5 mosaic.service-icon.icons */
const ICONS: Readonly<Record<string, SimpleIcon>> = {
  YouTube: siYoutube,
  ニコニコ: siNiconico,
};

/** @stability experimental */
export const BrandIcon = <Msg>({
  html,
  path,
  fill,
  size,
}: Readonly<{
  html: Html.H<Msg>;
  path: string;
  fill: string;
  size?: IconSize | undefined;
}>): ReturnType<Html.H<Msg>["svg"]["attr"]> =>
  Icon(html, {
    node: [["path", { ...Record.singleton("d", path), fill, stroke: "none" }]],
    size,
  });

/** @stability experimental */
export const ServiceIcon = <Msg>({
  html,
  service,
  size,
}: Readonly<{ html: Html.H<Msg>; service: string; size?: IconSize | undefined }>):
  | ReturnType<Html.H<Msg>["svg"]["attr"]>
  | string =>
  Option.match(Record.get(ICONS, service), {
    onNone: () => service,
    onSome: (icon) => BrandIcon({ html, path: icon.path, fill: `#${icon.hex}`, size }),
  });
