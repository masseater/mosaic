import { writeOutputs } from "@r_masseater/node-repo/actions";
import { Array as Arr, Config, Effect, Schema, String as Str, pipe } from "effect";
import { Command } from "effect/cli";

import { CHARACTERS } from "#/characters/index.ts";

/** @hime5 mosaic.characters-command.every */
const EVERY = "";

const taggedError = Schema.TaggedError;

class UnknownCharacter extends taggedError<UnknownCharacter, { readonly brand: unique symbol }>()(
  "UnknownCharacter",
  { message: Schema.String },
) {}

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
    return yield* UnknownCharacter.make({ message: `No character has the slug ${only}` });
  }
  return yield* writeOutputs({ characters: yield* encodeSlugs(slugs) });
});

/**
 * @hime5 mosaic.characters-command.command
 * @internal
 */
export const command = Command.make("mosaic-characters", {}, () => characters);
