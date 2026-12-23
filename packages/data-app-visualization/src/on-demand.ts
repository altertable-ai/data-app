import { useEffect, useEffectEvent, useState } from 'react';

/** Code that a page starts without, as `ActionMenu` does its popup. Declare it at
 * module level with an inline `import()`, which the build looks for. Import what it
 * loads from nowhere else, `index.ts` included, or bundlers put it back in the
 * page's first load.
 *
 * Call `loadOnInteraction` in an effect of what may need it, and `useOnDemand`
 * where it draws. */
export type OnDemand<Module> = {
  /** The module, once loaded. */
  readonly loaded: Module | undefined;
  /** Loads it now. A call after a failure tries again. */
  load: () => Promise<Module>;
  /** Loads it once someone uses the page, so it is there by the time they need it,
   * and a page that nobody touches, such as a capture, skips it. */
  loadOnInteraction: () => void;
};

export function onDemand<Module>(
  importModule: () => Promise<Module>,
  /** Reads a module that is in the script already. Only the build passes it, where
   * everything goes in one script. */
  linked?: () => Module
): OnDemand<Module> {
  let loaded: Module | undefined;
  let awaitingInteraction = false;

  async function load() {
    loaded = await importModule();
    return loaded;
  }

  return {
    get loaded() {
      return loaded ?? linked?.();
    },
    load,
    loadOnInteraction() {
      if (awaitingInteraction) return;
      awaitingInteraction = true;
      // Whoever needs the module loads it again, and reports a failure.
      firstInteraction()
        .then(load)
        .catch(() => {});
    },
  };
}

let interaction: Promise<void> | undefined;

/** Resolves once someone moves over the page, presses it, or types. */
function firstInteraction() {
  interaction ??= new Promise(resolve => {
    for (const type of ['pointerover', 'pointerdown', 'keydown'])
      document.addEventListener(type, () => resolve(), {
        capture: true,
        once: true,
      });
  });
  return interaction;
}

/** The module, loading it now if needed; undefined until then. A failure is
 * reported, then calls `onError`. Not `lazy`: React retries a suspended component
 * only once the page stops updating, which a page in motion never does. */
export function useOnDemand<Module>(
  source: OnDemand<Module>,
  onError: () => void
): Module | undefined {
  const [module, setModule] = useState(() => source.loaded);
  const fail = useEffectEvent((error: unknown) => {
    reportError(error);
    onError();
  });

  useEffect(() => {
    if (module) return;
    let current = true;
    source.load().then(
      loaded => {
        if (current) setModule(() => loaded);
      },
      (error: unknown) => {
        if (current) fail(error);
      }
    );
    return () => {
      current = false;
    };
  }, [source, module]);

  return module;
}
