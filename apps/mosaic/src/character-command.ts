import { writeOutputs } from "@r_masseater/node-repo/actions";
import { run } from "@r_masseater/node-repo/process";
import {
  Array as Arr,
  Config,
  Duration,
  Effect,
  FileSystem,
  Option,
  Path,
  Schema,
  pipe,
} from "effect";
import { Command } from "effect/cli";

import { manifestPath } from "#/assign-tiles/index.ts";

/** @hime5 mosaic.character-command.cache */
const CACHE = "apps/mosaic/crate/.cache";

/** @hime5 mosaic.character-command.persist */
const PERSIST = "apps/mosaic/crate/.persist";

/** @hime5 mosaic.character-command.public */
const PUBLIC = "apps/mosaic/public";

/** @hime5 mosaic.character-command.mosaic */
const MOSAIC = "target/release/mosaic";

const inRepository = Effect.fn(function* inRepository(file: string) {
  const path = yield* Path.Path;
  return path.resolve(import.meta.dirname, "..", "..", "..", file);
});

/** @hime5 mosaic.character-command.stagger-slots */
const STAGGER_SLOTS = 6;

/** @hime5 mosaic.character-command.stagger-seconds */
const STAGGER_SECONDS = 30;

/** @hime5 mosaic.character-command.songs-minutes */
const SONGS_MINUTES = 180;

/** @hime5 mosaic.character-command.build-minutes */
const BUILD_MINUTES = 300;

/** @hime5 mosaic.character-command.pooled */
const POOLED = [
  "small",
  "target.png",
  "vocadb/songs.json",
  "vocadb/progress.json",
  "thumbs.json",
  "niconico-og.json",
];

/** @hime5 mosaic.character-command.steps */
const STEPS = ["pool", "solve", "site"];

/** @hime5 mosaic.character-command.first-job */
const FIRST_JOB = 0;

const copied = Effect.fn(function* copied(from: string, to: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  yield* Effect.forEach(
    POOLED,
    (name) =>
      Effect.gen(function* entry() {
        const source = path.join(from, name);
        const present = yield* fs.exists(source);
        if (present) {
          const target = path.join(to, name);
          yield* fs.makeDirectory(path.dirname(target), { recursive: true });
          yield* fs.copy(source, target, { overwrite: true });
        }
      }),
    { concurrency: 1, discard: true },
  );
});

/** @hime5 mosaic.character-command.artifact */
const Artifact = Schema.Struct({ expired: Schema.Boolean });

/** @hime5 mosaic.character-command.artifacts */
const Artifacts = Schema.fromJsonString(Schema.Struct({ artifacts: Schema.Array(Artifact) }));

const decodeArtifacts = Schema.decodeEffect(Artifacts);

const isKept = Effect.fn(function* isKept(name: string) {
  const { artifacts } = yield* run("gh", [
    "api",
    `repos/{owner}/{repo}/actions/artifacts?name=${name}&per_page=100`,
  ]).pipe(Effect.flatMap(decodeArtifacts));
  return pipe(
    artifacts,
    Arr.some(({ expired }) => !expired),
  );
});

const restored = Effect.fn(function* restored(name: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* fs.makeTempDirectoryScoped();
  const persist = yield* inRepository(PERSIST);
  yield* fs.makeDirectory(persist, { recursive: true });
  yield* run("gh", ["run", "download", "--name", name, "--dir", directory], { show: true });
  yield* run("tar", ["--zstd", "-xf", path.join(directory, "fetched.tar.zst"), "-C", persist], {
    show: true,
  });
}, Effect.scoped);

const lastFetched = Effect.fn(function* lastFetched(slug: string) {
  const name = `fetched-${slug}`;
  const kept = yield* isKept(name);
  if (kept) {
    yield* restored(name);
  }
});

const directoriesOf = Effect.fn(function* directoriesOf(slug: string) {
  const path = yield* Path.Path;
  const cache = yield* inRepository(CACHE);
  const persist = yield* inRepository(PERSIST);
  return { cache: path.join(cache, slug), persist: path.join(persist, slug) };
});

/** @hime5 mosaic.character-command.outcome */
const OUTCOME = {
  built: "built",
  failed: "failed",
  timedOut: "timedOut",
} as const;

const fetchSongs = Effect.fn(function* fetchSongs(mosaic: string, slug: string) {
  const fetched = yield* run(mosaic, ["songs", slug], { show: true }).pipe(
    Effect.isSuccess,
    Effect.timeoutOption(Duration.minutes(SONGS_MINUTES)),
  );
  const outcome = Option.match(fetched, {
    onNone: () => Option.some(OUTCOME.timedOut),
    onSome: (done) => Option.liftPredicate(OUTCOME.failed, () => !done),
  });
  if (Option.isSome(outcome)) {
    yield* Effect.logWarning(
      `The songs of ${slug} were not all fetched, so the pool waits for the next run, which resumes from what was fetched`,
    );
  }
  return outcome;
});

const build = Effect.fn(function* build(slug: string) {
  const mosaic = yield* inRepository(MOSAIC);
  const jobIndex = yield* Config.Int("JOB_INDEX").pipe(Config.withDefault(FIRST_JOB));
  yield* Effect.sleep(Duration.seconds((jobIndex % STAGGER_SLOTS) * STAGGER_SECONDS));
  const stopped = yield* fetchSongs(mosaic, slug);
  if (Option.isSome(stopped)) {
    return stopped.value;
  }
  yield* Effect.forEach(STEPS, (step) => run(mosaic, [step, slug], { show: true }), {
    concurrency: 1,
    discard: true,
  });
  return OUTCOME.built;
});

const buildWithinBudget = Effect.fn(function* buildWithinBudget(slug: string) {
  const outcome = yield* build(slug).pipe(Effect.timeoutOption(Duration.minutes(BUILD_MINUTES)));
  if (Option.isNone(outcome)) {
    yield* Effect.logWarning(
      `The build of ${slug} did not finish in ${String(BUILD_MINUTES)} minutes, so what was built is kept for the next run, which resumes from it`,
    );
  }
  return Option.getOrElse(outcome, () => OUTCOME.timedOut);
});

const hasNewSite = Effect.fn(function* hasNewSite(slug: string) {
  const fs = yield* FileSystem.FileSystem;
  const manifest = yield* inRepository(`${PUBLIC}/${manifestPath(slug)}`);
  return yield* fs.exists(manifest);
});

/** @hime5 mosaic.character-command.character */
const character = Effect.gen(function* character() {
  const slug = yield* Config.String("CHARACTER");
  const { cache, persist } = yield* directoriesOf(slug);
  yield* lastFetched(slug);
  yield* copied(persist, cache);
  const outcome = yield* pipe(
    buildWithinBudget(slug),
    Effect.ensuring(copied(cache, persist).pipe(Effect.orDie)),
  );
  const isNew = yield* hasNewSite(slug);
  yield* writeOutputs({
    deploy: String(outcome === OUTCOME.built && isNew),
    resume: String(outcome === OUTCOME.timedOut),
  });
});

/**
 * @hime5 mosaic.character-command.command
 * @internal
 */
export const command = Command.make("mosaic-character", {}, () => character);
