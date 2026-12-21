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
export function serveSite({ name, port: defaultPort, pages, fetch }: Site) {
  const port = Number(process.env.PORT ?? defaultPort);
  try {
    const server = Bun.serve({
      hostname: '127.0.0.1',
      port,
      development: { hmr: true },
      routes: pages,
      fetch: fetch ?? (() => new Response('Not found', { status: 404 })),
    });
    const urls = Object.keys(pages).map(
      path => `  ${new URL(path, server.url)}`
    );
    console.log([name, ...urls].join('\n'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error;
    console.error(
      `Port ${port} is in use, perhaps by another worktree. Set another one: PORT=${port + 100}`
    );
    process.exit(1);
  }
}
