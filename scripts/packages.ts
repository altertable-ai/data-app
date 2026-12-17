import bun from '@/packages/data-app-bun/package.json';
import embed from '@/packages/data-app-embed/package.json';
import examples from '@/packages/data-app-examples/package.json';
import manifest from '@/packages/data-app-manifest/package.json';
import react from '@/packages/data-app-react/package.json';
import runtime from '@/packages/data-app-runtime/package.json';
import upgrade from '@/packages/data-app-upgrade/package.json';
import visualization from '@/packages/data-app-visualization/package.json';
import worker from '@/packages/data-app-worker/package.json';
import core from '@/packages/data-app/package.json';

/** Dependency order defines pack and publication order. */
export const packages = [
  manifest,
  core,
  visualization,
  embed,
  react,
  runtime,
  bun,
  worker,
  examples,
  upgrade,
].map(manifest => ({
  manifest,
  directory: `packages/${manifest.name.slice('@altertable/'.length)}`,
}));
