import {
  Array,
  Effect,
  Function,
  MutableHashMap,
  Number as Num,
  Option,
  Order,
  pipe,
} from "effect";

import type { Fork } from "#/mosaic-page/view-mosaic/fork.ts";

import type { Pipelines } from "./gpu-pipelines.ts";

/** @hime5 mosaic.gpu-textures.max-mip-levels */
const MAX_MIP_LEVELS = 4;

/** @hime5 mosaic.gpu-textures.texture-limit */
const TEXTURE_LIMIT = 160;

/** @hime5 mosaic.gpu-textures.smallest */
const SMALLEST = 1;

/** @hime5 mosaic.gpu-textures.halving */
const HALVING = 2;

/** @hime5 mosaic.gpu-textures.unused */
const UNUSED = -1;

/** @hime5 mosaic.gpu-textures.uploaded */
export interface Uploaded {
  readonly texture: GPUTexture;
  readonly group: GPUBindGroup;
}

/** @hime5 mosaic.gpu-textures.slot */
type Slot =
  | Readonly<{ status: "pending" }>
  | Readonly<{ status: "ready"; uploaded: Uploaded; used: number }>;

/** @hime5 mosaic.gpu-textures.slots */
interface Slots {
  readonly get: (image: HTMLImageElement) => Option.Option<Slot>;
  readonly set: (image: HTMLImageElement, slot: Slot) => void;
  readonly discard: (image: HTMLImageElement) => void;
  readonly entries: () => readonly (readonly [HTMLImageElement, Slot])[];
  readonly size: () => number;
}

/** @hime5 mosaic.gpu-textures.usage */
type Usage = readonly [HTMLImageElement, number];

/** @hime5 mosaic.gpu-textures.textures */
export interface Textures {
  readonly get: (image: HTMLImageElement, frame: number) => Option.Option<Uploaded>;
  readonly ensure: (image: HTMLImageElement) => Effect.Effect<void>;
  readonly sweep: (frame: number) => void;
}

/** @hime5 mosaic.gpu-textures.context */
export interface Context {
  readonly device: GPUDevice;
  readonly pipelines: Pipelines;
  readonly onReady: () => void;
  readonly fork: Fork;
}

/** @hime5 mosaic.gpu-textures.level */
interface Level {
  readonly image: HTMLImageElement;
  readonly texture: GPUTexture;
  readonly level: number;
}

const levelSize = (size: number, level: number): number =>
  Math.max(SMALLEST, Math.floor(size / HALVING ** level));

const mipCount = (image: HTMLImageElement): number => {
  const shorter = Math.min(image.naturalWidth, image.naturalHeight);
  return Math.min(MAX_MIP_LEVELS, Math.floor(Math.log2(shorter)) + SMALLEST);
};

const resized = ({ image, level }: Level): Effect.Effect<ImageBitmap> =>
  Effect.promise(() =>
    createImageBitmap(image, {
      resizeWidth: levelSize(image.naturalWidth, level),
      resizeHeight: levelSize(image.naturalHeight, level),
      resizeQuality: "high",
    }),
  );

const copyLevel =
  (device: GPUDevice) =>
  (at: Level): Effect.Effect<void> =>
    Effect.map(resized(at), (bitmap) => {
      device.queue.copyExternalImageToTexture(
        { source: bitmap },
        { texture: at.texture, mipLevel: at.level, premultipliedAlpha: true },
        [bitmap.width, bitmap.height],
      );
      bitmap.close();
    });

const textureFor = (device: GPUDevice, image: HTMLImageElement): GPUTexture =>
  device.createTexture({
    size: [image.naturalWidth, image.naturalHeight],
    format: "rgba8unorm",
    mipLevelCount: mipCount(image),
    usage: Num.sumAll([
      GPUTextureUsage.TEXTURE_BINDING,
      GPUTextureUsage.COPY_DST,
      GPUTextureUsage.RENDER_ATTACHMENT,
    ]),
  });

const uploadImage =
  (device: GPUDevice) =>
  (image: HTMLImageElement): Effect.Effect<GPUTexture> => {
    const texture = textureFor(device, image);
    return pipe(
      Array.makeBy(texture.mipLevelCount, Function.identity),
      Array.map((level) => copyLevel(device)({ image, texture, level })),
      Effect.all,
      Effect.as(texture),
      Effect.withSpan("mosaic.gpu.upload", { attributes: { width: image.naturalWidth } }),
    );
  };

const register =
  (context: Context, slots: Slots) =>
  (image: HTMLImageElement): Effect.Effect<void> =>
    Effect.map(uploadImage(context.device)(image), (texture) => {
      const group = context.pipelines.drawGroup(texture);
      slots.set(image, {
        status: "ready",
        uploaded: { texture, group },
        used: UNUSED,
      });
      context.onReady();
    });

const byUse = Order.mapInput(Order.Number, (usage: Usage) => usage[SMALLEST]);

const evictable = (slots: Slots, frame: number): readonly Usage[] =>
  pipe(
    slots.entries(),
    Array.flatMap(([image, slot]): readonly Usage[] => {
      if (slot.status === "ready" && slot.used < frame) {
        return [[image, slot.used]];
      }
      return [];
    }),
    Array.sortWith((usage: Usage) => usage, byUse),
  );

const surplus = (slots: Slots, frame: number): readonly HTMLImageElement[] =>
  pipe(
    evictable(slots, frame),
    Array.take(slots.size() - TEXTURE_LIMIT),
    Array.map(([image]) => image),
  );

const lookup =
  (context: Context, slots: Slots) =>
  (image: HTMLImageElement, frame: number): Option.Option<Uploaded> =>
    Option.match(slots.get(image), {
      onNone: () => {
        slots.set(image, { status: "pending" });
        context.fork(register(context, slots)(image));
        return Option.none();
      },
      onSome: (slot) => {
        if (slot.status === "pending") {
          return Option.none();
        }
        slots.set(image, { ...slot, used: frame });
        return Option.some(slot.uploaded);
      },
    });

const createSlots = (): Slots => {
  const map = MutableHashMap.empty<string, readonly [HTMLImageElement, Slot]>();
  return {
    get: (image) =>
      map.pipe(
        MutableHashMap.get(image.src),
        Option.map(([, slot]) => slot),
      ),
    set: (image, slot): void => {
      MutableHashMap.set(map, image.src, [image, slot]);
    },
    discard: (image): void => {
      for (const [, slot] of pipe(map, MutableHashMap.get(image.src), Option.toArray)) {
        if (slot.status === "ready") {
          slot.uploaded.texture.destroy();
        }
      }
      MutableHashMap.remove(map, image.src);
    },
    entries: () => map.pipe(MutableHashMap.values, Array.fromIterable),
    size: () => MutableHashMap.size(map),
  };
};

export const createTextures = (context: Context): Textures => {
  const slots = createSlots();
  return {
    get: lookup(context, slots),
    ensure: register(context, slots),
    sweep: (frame): void => {
      if (slots.size() > TEXTURE_LIMIT) {
        for (const image of surplus(slots, frame)) {
          slots.discard(image);
        }
      }
    },
  };
};
