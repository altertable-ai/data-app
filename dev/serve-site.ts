import type { HTMLBundle, Server } from 'bun';

type Site = {
  name: string;
  /** Used unless `PORT` is set. */
  port: number;
  pages: Record<string, HTMLBundle>;
  fetch?: (
    request: Request,
    server: Server<undefined>
  ) => Response | Promise<Response>;
};

/** Serve one dev site and print the address of each page. */
export function serveSite({ name, port, pages, fetch }: Site) {
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: Number(process.env.PORT ?? port),
    development: { hmr: true },
    routes: pages,
    fetch: fetch ?? (() => new Response('Not found', { status: 404 })),
  });
  console.log(
    [
      name,
      ...Object.keys(pages).map(path => `  ${new URL(path, server.url)}`),
    ].join('\n')
  );
}
