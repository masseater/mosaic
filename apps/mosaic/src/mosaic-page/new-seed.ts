import { Effect, Random } from "effect";
import { Command, Router } from "effect/ui";
import type { Component } from "effect/ui";

import { AppRoute } from "#/config/index.ts";
import type { MosaicRoute } from "#/config/index.ts";

import { MosaicMessage } from "./mosaic-message.ts";

/**
 * @hime5 mosaic.new-seed.new-seed
 * @stability experimental
 */
export const NewSeed = Command.make("NewSeed", {}, () =>
  Random.nextInt.pipe(Effect.map((seed) => MosaicMessage.GotSeed({ seed }))),
);

/** @stability experimental */
export const keepSeed = (
  route: typeof MosaicRoute.Type,
  seed: number,
): Command.Mapped<
  Command.Issued<Router.PatchOutcome, Router.PatchSearch, Router.PatchOutcome, "Effect">,
  Component.Noop
> => Router.patchSearch(AppRoute, route, { seed }).pipe(Command.asNoop);
