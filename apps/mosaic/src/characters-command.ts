import { fail, writeOutputs } from "@r_masseater/node-repo/github-workflow";
import { runMain } from "@r_masseater/node-repo/node-main";
import { Array as Arr, Config, Effect, Schema, String as Str, pipe } from "effect";

import { CHARACTERS } from "#/characters/index.ts";

/** @hime5 mosaic.characters-command.every */
const EVERY = "";

const encodeSlugs = Schema.encodeEffect(Schema.fromJsonString(Schema.Array(Schema.String)));

/** @hime5 mosaic.characters-command.characters */
const characters = Effect.gen(function* characters() {
  const only = yield* Config.String("ONLY").pipe(Config.withDefault(EVERY));
  const slugs = pipe(
    CHARACTERS,
    Arr.map(({ slug }) => slug),
    Arr.filter((slug) => Str.isEmpty(only) || slug === only),
  );
  if (Arr.isReadonlyArrayEmpty(slugs)) {
    return yield* fail(`No character has the slug ${only}`);
  }
  return yield* writeOutputs({ characters: yield* encodeSlugs(slugs) });
});

export const runCharacters = (): void => {
  runMain("mosaic-characters")(characters);
};
