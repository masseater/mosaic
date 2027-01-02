import { Effect } from "effect";

/** @hime5 mosaic.fork.fork */
export type Fork = (effect: Effect.Effect<unknown>) => void;

export const pageFork: Effect.Effect<Fork> = Effect.map(
  Effect.context(),
  (context): Fork =>
    (effect) => {
      Effect.runForkWith(context)(effect);
    },
);
