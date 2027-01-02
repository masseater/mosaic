import {
  Effect,
  Exit,
  Function,
  Option,
  Predicate,
  Queue,
  Result,
  Schema,
  Scope,
  Stream,
  pipe,
} from "effect";
import { Mount, UiSchema } from "effect/ui";

import type { Visit } from "#/mosaic/index.ts";

import { pageFork } from "./fork.ts";
import { onCached, onRestored } from "./page-cache.ts";
import { focus, select } from "./scene.ts";
import { ViewerRequest } from "./viewer-request.ts";
import type { ViewerRequestValue } from "./viewer-request.ts";
import { createViewerStore } from "./viewer-store.ts";
import type { ViewerSnapshot, ViewerStore } from "./viewer-store.ts";
import { mountViewer } from "./viewer.ts";

/** @hime5 mosaic.mosaic-viewer.snapshot-arg */
const SnapshotArg = Schema.declare((input: unknown): input is ViewerSnapshot =>
  Predicate.isObject(input),
);

/**
 * @hime5 mosaic.mosaic-viewer.viewer-event
 * @stability experimental
 */
export const ViewerEvent = UiSchema.TaggedEnum({
  Changed: { snapshot: SnapshotArg },
  Restored: {},
});

/** @stability experimental */
export type ViewerEventValue = typeof ViewerEvent.Type;

/** @hime5 mosaic.mosaic-viewer.visit-arg */
const VisitArg = Schema.declare((input: unknown): input is Visit => Predicate.isObject(input));

const applied = Effect.fnUntraced(function* applied(
  store: ViewerStore,
  request: ViewerRequestValue,
) {
  const now = yield* Effect.sync(() => performance.now());
  store.step(
    ViewerRequest.match(request, {
      Focus: ({ tile }) => focus({ tile, now }),
      Deselect: () => select(Option.none()),
    }),
  );
});

const watched = Effect.fnUntraced(function* watched({
  canvas,
  visit,
  store,
  events,
}: Readonly<{
  canvas: HTMLCanvasElement;
  visit: Visit;
  store: ViewerStore;
  events: Queue.Queue<ViewerEventValue>;
}>) {
  const fork = yield* pageFork;
  const own = yield* Effect.scope;
  const mounted = yield* Scope.fork(own);
  yield* mountViewer({ canvas, visit, store }).pipe(Scope.provide(mounted));
  const stopCached = onCached(globalThis)(() => {
    fork(Scope.close(mounted, Exit.void));
  });
  const stopRestored = onRestored(globalThis)(() => {
    Queue.offerUnsafe(events, ViewerEvent.Restored());
  });
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      stopRestored();
      stopCached();
    }),
  );
});

/** @stability experimental */
export const MosaicViewer = Mount.makeStream(
  "MosaicViewer",
  { args: { visit: VisitArg, request: Schema.Option(ViewerRequest) } },
  (canvas: HTMLCanvasElement, { visit }, changes) =>
    Stream.unwrap(
      Effect.gen(function* viewer() {
        const events = yield* Queue.unbounded<ViewerEventValue>();
        const store = createViewerStore((snapshot) => {
          Queue.offerUnsafe(events, ViewerEvent.Changed({ snapshot }));
        });
        yield* watched({ canvas, visit, store, events });
        yield* Effect.forkScoped(
          pipe(
            changes,
            Stream.filterMap(({ request }) => Result.fromOption(request, Function.constVoid)),
            Stream.changesWith((left, right) => left.id === right.id),
            Stream.runForEach((request) => applied(store, request)),
          ),
        );
        return Stream.fromQueue(events);
      }),
    ),
);
