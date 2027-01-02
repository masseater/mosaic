import { Predicate } from "effect";

const whenPersisted =
  (type: "pagehide" | "pageshow") =>
  (page: Readonly<Pick<EventTarget, "addEventListener" | "removeEventListener">>) =>
  (run: () => void): (() => void) => {
    const listener = (event: unknown): void => {
      if (Predicate.hasProperty(event, "persisted") && event.persisted === true) {
        run();
      }
    };
    page.addEventListener(type, listener);
    return () => {
      page.removeEventListener(type, listener);
    };
  };

export const onCached = whenPersisted("pagehide");

export const onRestored = whenPersisted("pageshow");
