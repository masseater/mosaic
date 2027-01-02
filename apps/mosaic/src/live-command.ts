import { Effect, FileSystem, Option, Path, Predicate, Schedule } from "effect";
import { Command } from "effect/cli";
import { HttpClient, HttpClientResponse } from "effect/http";
import type { HttpClientError } from "effect/http";

import { manifestPath } from "#/assign-tiles/index.ts";
import { CHARACTERS } from "#/characters/index.ts";
import { BASE_PATH } from "#/config/index.ts";

/** @hime5 mosaic.live-command.origin */
const ORIGIN = `https://masseater.dev${BASE_PATH}`;

/** @hime5 mosaic.live-command.retries */
const RETRIES = 3;

/** @hime5 mosaic.live-command.not-found */
const NOT_FOUND = 404;

/** @hime5 mosaic.live-command.published */
const PUBLISHED = "../public";

const fetched = Effect.fn(function* fetched(file: string) {
  const client = yield* HttpClient.HttpClient;
  const response = yield* client.get(`${ORIGIN}/${file}`);
  const ok = yield* HttpClientResponse.filterStatusOk(response);
  const text = yield* ok.text;
  return text;
});

const isMissing = (error: HttpClientError.HttpClientError): boolean =>
  Predicate.isTagged(error.reason, "StatusCodeError") && error.reason.response.status === NOT_FOUND;

const retried = (
  file: string,
): Effect.Effect<string, Effect.Error<ReturnType<typeof fetched>>, HttpClient.HttpClient> =>
  fetched(file).pipe(Effect.retry(Schedule.recurs(RETRIES)));

const published = Effect.fn(function* published(file: string, text: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = path.resolve(import.meta.dirname, PUBLISHED);
  const target = path.join(root, file);
  yield* fs.makeDirectory(path.dirname(target), { recursive: true });
  yield* fs.writeFileString(target, text);
});

const prerendered = Effect.fn(function* prerendered(slug: string) {
  const manifest = yield* retried(manifestPath(slug)).pipe(
    Effect.asSome,
    Effect.catchIf(isMissing, () => Effect.succeedNone),
  );
  yield* Option.match(manifest, {
    onNone: () =>
      Effect.logWarning(`${slug} has no published manifest, so its pages have no card image`),
    onSome: (text) => published(manifestPath(slug), text),
  });
});

/** @hime5 mosaic.live-command.live */
const live = Effect.forEach(CHARACTERS, ({ slug }) => prerendered(slug), {
  concurrency: 1,
  discard: true,
});

/**
 * @hime5 mosaic.live-command.command
 * @internal
 */
export const command = Command.make("mosaic-live", {}, () => live);
