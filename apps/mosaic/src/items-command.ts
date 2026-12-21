import { writeOutputs } from "@r_masseater/node-repo/github-workflow";
import { runMain } from "@r_masseater/node-repo/node-main";
import { Array as Arr, Effect, Schema, pipe } from "effect";

import { CHARACTERS } from "#/characters/index.ts";

const encodeSlugs = Schema.encodeEffect(Schema.fromJsonString(Schema.Array(Schema.String)));

/** @hime5 mosaic.items-command.items */
const items = Effect.gen(function* items() {
  const slugs = yield* encodeSlugs(
    pipe(
      CHARACTERS,
      Arr.map(({ slug }) => slug),
    ),
  );
  yield* writeOutputs({ items: slugs });
});

export const runItems = (): void => {
  runMain("mosaic-items")(items);
};
