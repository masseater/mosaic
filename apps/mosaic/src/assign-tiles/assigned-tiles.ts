import { Array, Option, pipe } from "effect";

export const assignedTiles = <Tile>({
  choice,
  lists,
}: Readonly<{ choice: readonly number[]; lists: readonly (readonly Tile[])[] }>): readonly Tile[] =>
  pipe(
    choice,
    Array.map((variant, index) =>
      pipe(
        Array.get(lists, variant),
        Option.flatMap((list) => Array.get(list, index)),
      ),
    ),
    Array.getSomes,
  );
