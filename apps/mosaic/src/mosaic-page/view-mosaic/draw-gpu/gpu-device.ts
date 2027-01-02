import { Effect, Option, Schema } from "effect";

import { releaseOnUnmount, whileMounted } from "./gpu-lifetime.ts";
import { trackDevice } from "./gpu-telemetry.ts";

/** @hime5 mosaic.gpu-device.gpu */
export interface Gpu {
  readonly device: GPUDevice;
  readonly context: GPUCanvasContext;
  readonly format: GPUTextureFormat;
}

const taggedError = Schema.TaggedError;

class GpuRequestFailed extends taggedError<GpuRequestFailed, { readonly brand: unique symbol }>()(
  "GpuRequestFailed",
  { step: Schema.String },
) {}

const requestDevice = Effect.fnUntraced(
  function* requestDevice() {
    if (!("gpu" in navigator)) {
      return Option.none<GPUDevice>();
    }
    const adapter = yield* Effect.tryPromise({
      try: () => navigator.gpu.requestAdapter(),
      catch: () => GpuRequestFailed.make({ step: "adapter" }),
    });
    if (adapter === null) {
      return Option.none<GPUDevice>();
    }
    const device = yield* Effect.tryPromise({
      try: () => adapter.requestDevice(),
      catch: () => GpuRequestFailed.make({ step: "device" }),
    });
    return Option.some(device);
  },
  Effect.catchTag("GpuRequestFailed", ({ step }) =>
    Effect.as(Effect.annotateCurrentSpan("mosaic.gpu.failed_step", step), Option.none<GPUDevice>()),
  ),
);

const configure = Effect.fnUntraced(function* configure(
  canvas: HTMLCanvasElement,
  device: GPUDevice,
) {
  const context = yield* Effect.sync(() => canvas.getContext("webgpu"));
  if (context === null) {
    device.destroy();
    return Option.none<Gpu>();
  }
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: "premultiplied" });
  return Option.some<Gpu>({ device, context, format });
});

export const acquireGpu = Effect.fnUntraced(function* acquireGpu({
  canvas,
  signal,
}: Readonly<{ canvas: HTMLCanvasElement; signal: AbortSignal }>) {
  const requested = yield* requestDevice();
  const device = requested.pipe(Option.flatMap(whileMounted(signal)));
  if (Option.isNone(device)) {
    return Option.none<Gpu>();
  }
  yield* trackDevice(device.value);
  const gpu = yield* configure(canvas, device.value);
  return gpu.pipe(Option.map(releaseOnUnmount(signal)));
}, Effect.withSpan("mosaic.gpu.acquire"));
