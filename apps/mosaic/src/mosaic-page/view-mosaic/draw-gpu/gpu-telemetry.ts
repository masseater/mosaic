import { Context, Effect, Number as Num, Predicate, Ref } from "effect";

import { pageFork } from "#/mosaic-page/view-mosaic/fork.ts";

/** @hime5 mosaic.gpu-telemetry.no-devices */
const NO_DEVICES = 0;

/** @hime5 mosaic.gpu-telemetry.live-devices */
const LiveDevices = Context.Reference("mosaic/LiveDevices", {
  defaultValue: () => ({ count: Ref.makeUnsafe(NO_DEVICES), watching: Ref.makeUnsafe(false) }),
});

const persistedOf = (event: unknown): boolean =>
  Predicate.hasProperty(event, "persisted") && event.persisted === true;

const reportHide = Effect.fnUntraced(function* reportHide(persisted: boolean) {
  const { count } = yield* LiveDevices;
  const devices = yield* Ref.get(count);
  yield* Effect.annotateCurrentSpan({
    "mosaic.gpu.live_devices": devices,
    "mosaic.page.persisted": persisted,
  });
}, Effect.withSpan("mosaic.page.hide"));

const watchPageHide = Effect.fnUntraced(function* watchPageHide() {
  const { watching } = yield* LiveDevices;
  if (yield* Ref.getAndSet(watching, true)) {
    return;
  }
  const fork = yield* pageFork;
  globalThis.addEventListener(
    "pagehide",
    (event) => {
      fork(reportHide(persistedOf(event)));
    },
    { capture: true },
  );
});

const lifetime = Effect.fnUntraced(function* lifetime(device: GPUDevice) {
  const { count } = yield* LiveDevices;
  yield* Ref.update(count, Num.increment);
  const { reason } = yield* Effect.promise(() => device.lost);
  yield* Ref.update(count, Num.decrement);
  yield* Effect.annotateCurrentSpan("mosaic.gpu.lost_reason", reason);
}, Effect.withSpan("mosaic.gpu.device"));

export const trackDevice = Effect.fnUntraced(function* trackDevice(device: GPUDevice) {
  yield* watchPageHide();
  yield* Effect.forkDetach(lifetime(device), { startImmediately: true });
});
