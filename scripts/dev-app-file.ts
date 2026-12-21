import { checkoutRoot } from '@/scripts/dev-app-environment';

/** Preview a single-file app in the SDK's host, bundled with this checkout. */
export async function previewFile(
  file: string,
  environment: Record<string, string | undefined>
) {
  const [{ serveAppFile }, { localLakehouse }] = await Promise.all([
    import('@altertable/data-app-bun/preview'),
    import('@altertable/data-app-bun'),
  ]);
  const preview = await serveAppFile({
    file,
    port: Number(environment.PORT ?? 25937),
    lakehouse: localLakehouse(environment),
    resolveDependency: specifier => Bun.resolveSync(specifier, checkoutRoot),
  });
  console.log(`Data app ${file} running at ${preview.url}`);
  const { promise: exited, resolve } = Promise.withResolvers<number>();
  return {
    exited,
    async stop() {
      await preview.stop();
      resolve(0);
    },
  };
}
