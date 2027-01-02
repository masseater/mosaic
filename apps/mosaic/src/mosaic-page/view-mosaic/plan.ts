import { Array, Number as Num, Option, pipe } from "effect";

import { CELL_HEIGHT, CELL_WIDTH } from "./camera.ts";
import type { Level } from "./compose.ts";
import type { Scene } from "./scene.ts";
import type { Sprites } from "./sprites.ts";

/** @hime5 mosaic.plan.tile-cells */
const TILE_CELLS = 1;

/** @hime5 mosaic.plan.origin */
const ORIGIN = 0;

/** @hime5 mosaic.plan.overview */
const OVERVIEW = 0;

/** @hime5 mosaic.plan.hover-min-tile-pixels */
const HOVER_MIN_TILE_PIXELS = 10;

/** @hime5 mosaic.plan.hover-width */
const HOVER_WIDTH = 2;

/** @hime5 mosaic.plan.selection-width */
const SELECTION_WIDTH = 3;

/** @hime5 mosaic.plan.span */
export interface Span {
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
}

/** @hime5 mosaic.plan.sprite-block */
export interface SpriteBlock {
  readonly image: HTMLImageElement;
  readonly span: Span;
}

/** @hime5 mosaic.plan.outline */
export interface Outline {
  readonly span: Span;
  readonly width: number;
  readonly kind: "hover" | "selection";
}

/** @hime5 mosaic.plan.source */
export interface Source {
  readonly scene: Scene;
  readonly sprites: Sprites;
}

/** @hime5 mosaic.plan.range */
interface Range {
  readonly firstCol: number;
  readonly lastCol: number;
  readonly firstRow: number;
  readonly lastRow: number;
}

/** @hime5 mosaic.plan.block-at */
interface BlockAt {
  readonly sheet: number;
  readonly level: Level;
  readonly request: boolean;
}

const cellSpan = (scene: Scene, cell: number): Span => ({
  col: cell % scene.grid.cols,
  row: Math.floor(cell / scene.grid.cols),
  cols: TILE_CELLS,
  rows: TILE_CELLS,
});

const visibleRange = (
  offset: number,
  size: number,
  extent: Readonly<{ view: number; count: number }>,
): readonly [number, number] => [
  Math.max(ORIGIN, Math.floor(-offset / size)),
  Math.min(Num.decrement(extent.count), Math.floor((extent.view - offset) / size)),
];

const visible = (scene: Scene): Range => {
  const { camera, grid, viewport } = scene;
  const [firstCol, lastCol] = visibleRange(camera.left, CELL_WIDTH * camera.scale, {
    view: viewport.width,
    count: grid.cols,
  });
  const [firstRow, lastRow] = visibleRange(camera.top, CELL_HEIGHT * camera.scale, {
    view: viewport.height,
    count: grid.rows,
  });
  return { firstCol, lastCol, firstRow, lastRow };
};

const blockItem = (
  { sprites }: Source,
  { sheet, level, request }: BlockAt,
  [column, row]: readonly [number, number],
): Option.Option<SpriteBlock> =>
  Option.map(sprites.block({ sheet, column, row, request }), (image) => ({
    image,
    span: {
      col: column * level.block,
      row: row * level.block,
      cols: image.naturalWidth / level.tw,
      rows: image.naturalHeight / level.th,
    },
  }));

const blocksOf = (range: Range, level: Level): readonly (readonly [number, number])[] => {
  const blocks: (readonly [number, number])[] = [];
  for (
    let row = Math.floor(range.firstRow / level.block);
    row * level.block <= range.lastRow;
    row = Num.increment(row)
  ) {
    for (
      let col = Math.floor(range.firstCol / level.block);
      col * level.block <= range.lastCol;
      col = Num.increment(col)
    ) {
      blocks.push([col, row]);
    }
  }
  return blocks;
};

const sheetItems = (source: Source, sheet: number, request: boolean): readonly SpriteBlock[] =>
  Option.match(Array.get(source.sprites.levels, sheet), {
    onNone: (): readonly SpriteBlock[] => [],
    onSome: (level) =>
      pipe(
        blocksOf(visible(source.scene), level),
        Array.map((at) => blockItem(source, { sheet, level, request }, at)),
        Array.getSomes,
      ),
  });

export const planImages = (source: Source): readonly SpriteBlock[] => {
  const { scene, sprites } = source;
  const wanted = sprites.levelFor(CELL_WIDTH * scene.camera.scale * scene.ratio);
  const sharpest = Math.min(wanted, Num.decrement(sprites.levels.length));
  const sheets = Array.flatMap(Array.range(ORIGIN, sharpest), (sheet) =>
    sheetItems(source, sheet, sheet === sharpest),
  );
  return sheets;
};

export const overview = (source: Source): Option.Option<SpriteBlock> =>
  Option.flatMap(Array.get(source.sprites.levels, OVERVIEW), (level) =>
    blockItem(source, { sheet: OVERVIEW, level, request: true }, [ORIGIN, ORIGIN]),
  );

const outlineOf =
  (scene: Scene) =>
  (tile: number, style: Omit<Outline, "span">): Option.Option<Outline> =>
    Option.map(Array.get(scene.cells, tile), (cell) => ({ ...style, span: cellSpan(scene, cell) }));

export const planOutlines = (scene: Scene): readonly Outline[] => {
  const outline = outlineOf(scene);
  const hover = pipe(
    scene.hover,
    Option.filter(() => CELL_WIDTH * scene.camera.scale > HOVER_MIN_TILE_PIXELS),
    Option.flatMap((tile) => outline(tile, { width: HOVER_WIDTH, kind: "hover" })),
  );
  const selection = pipe(
    scene.selection,
    Option.flatMap((tile) => outline(tile, { width: SELECTION_WIDTH, kind: "selection" })),
  );
  return Array.getSomes([hover, selection]);
};
