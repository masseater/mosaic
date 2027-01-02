import { Array, Effect, Function, Number as Num, Option, Order, Random, pipe } from "effect";

import type { Candidates as CandidatesSchema } from "./mosaic.ts";

/** @hime5 mosaic.assign.edge */
interface Edge {
  readonly cell: number;
  readonly thumbnail: number;
  readonly score: number;
}

/** @hime5 mosaic.assign.options */
type Options = readonly (readonly Edge[])[];

/** @hime5 mosaic.assign.owner */
type Owner = (cell: number) => Option.Option<number>;

/** @hime5 mosaic.assign.temperature */
const TEMPERATURE = 40;

/** @hime5 mosaic.assign.ban-rate */
const BAN_RATE = 0.5;

/** @hime5 mosaic.assign.ban-penalty */
const BAN_PENALTY = 1_000_000;

/** @hime5 mosaic.assign.no-penalty */
const NO_PENALTY = 0;

/** @hime5 mosaic.assign.best-variant */
const BEST_VARIANT = 0;

const byScore = (edges: readonly Edge[]): readonly Edge[] =>
  pipe(
    edges,
    Array.sortWith((edge: Edge) => edge.score, Order.Number),
  );

/** @hime5 mosaic.assign.gumbel */
const gumbel = pipe(
  Random.next,
  Effect.map((uniform) => -Math.log(-Math.log(Math.max(uniform, Number.EPSILON)))),
);

const thumbnailCount = (candidates: typeof CandidatesSchema.Type): number =>
  pipe(
    candidates,
    Array.flatten,
    Array.map(([thumbnail]) => Num.increment(thumbnail)),
    Option.liftPredicate(Array.isArrayNonEmpty),
    Option.map(Array.max(Order.Number)),
    Option.getOrElse(() => BEST_VARIANT),
  );

const banPenalties = (count: number): Effect.Effect<readonly number[]> =>
  Effect.forEach(
    Array.makeBy(count, Function.identity),
    () => Random.next.pipe(Effect.map((draw) => Number(draw < BAN_RATE) * BAN_PENALTY)),
    { concurrency: 1 },
  );

const scoredOptions = (candidates: typeof CandidatesSchema.Type): Effect.Effect<Options> =>
  Effect.flatMap(banPenalties(thumbnailCount(candidates)), (penalties) =>
    Effect.forEach(
      candidates,
      (options, cell) =>
        pipe(
          options,
          (items) =>
            Effect.forEach(
              items,
              ([thumbnail, error]) =>
                pipe(
                  gumbel,
                  Effect.map((noise) => ({
                    cell,
                    thumbnail,
                    score: error + (penalties[thumbnail] ?? NO_PENALTY) - TEMPERATURE * noise,
                  })),
                ),
              { concurrency: 1 },
            ),
          Effect.map(byScore),
        ),
      { concurrency: 1 },
    ),
  );

const greedy = (options: Options): Map<number, number> => {
  const owner = new Map<number, number>();
  const placed = new Set<number>();
  for (const edge of byScore(Array.flatten(options))) {
    if (!placed.has(edge.cell) && !owner.has(edge.thumbnail)) {
      owner.set(edge.thumbnail, edge.cell);
      placed.add(edge.cell);
    }
  }
  return owner;
};

const matchAll = (options: Options): Owner => {
  const owner = greedy(options);
  const seen = new Map<number, number>();
  const augment = (cell: number, stamp: number): boolean => {
    const claim = ({ thumbnail }: Edge): boolean => {
      if (seen.get(thumbnail) === stamp) {
        return false;
      }
      seen.set(thumbnail, stamp);
      const free = Option.match(Option.fromNullishOr(owner.get(thumbnail)), {
        onNone: () => true,
        onSome: (holder) => augment(holder, stamp),
      });
      if (free) {
        owner.set(thumbnail, cell);
      }
      return free;
    };
    return pipe(
      options[cell] ?? [],
      Array.some((edge) => claim(edge)),
    );
  };
  const placed = new Set(owner.values());
  const unplaced = Array.filter(
    Array.makeBy(options.length, Function.identity),
    (cell) => !placed.has(cell),
  );
  for (const [stamp, cell] of unplaced.entries()) {
    augment(cell, stamp);
  }
  const byCell = new Map(
    Array.map(Array.fromIterable(owner), ([thumbnail, cell]) => [cell, thumbnail]),
  );
  return (cell) => Option.fromNullishOr(byCell.get(cell));
};

const choiceOf =
  (matched: Owner) =>
  (options: (typeof CandidatesSchema.Type)[number], cell: number): number =>
    pipe(
      options,
      Array.findFirstIndex(([thumbnail]) => Option.contains(matched(cell), thumbnail)),
      Option.getOrElse(() => BEST_VARIANT),
    );

export const assignVariants = ({
  candidates,
  seed,
}: Readonly<{ candidates: typeof CandidatesSchema.Type; seed: number }>): Effect.Effect<
  readonly number[]
> =>
  pipe(
    scoredOptions(candidates),
    Effect.map((options) => {
      const matched = matchAll(options);
      return pipe(candidates, Array.map(choiceOf(matched)));
    }),
    Random.withSeed(seed),
  );
