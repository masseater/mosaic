import type { verbatim } from "@r_masseater/plover";

import { messages } from "#/messages.ts";
import { mosaicTitle } from "#/mosaic/index.ts";

type LocalizedText = ReturnType<typeof verbatim>;

/** @stability experimental */
export const creditsTitle = (slug: string): LocalizedText =>
  messages.text("creditsTitle", { mosaic: mosaicTitle(slug) });
