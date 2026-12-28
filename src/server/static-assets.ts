import { readdir, readFile } from 'fs/promises';
import { extname, join, sep } from 'path';

export interface Asset {
  type: string;
  content: Buffer;
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
};

/**
 * Reads the built UI into memory, keyed by request path. Requests are looked up
 * in this map, so they can never reach other files.
 */
export const loadAssets = async (dir: string): Promise<Map<string, Asset>> => {
  const names = (await readdir(dir, { recursive: true, encoding: 'utf8' }))
    .filter((name) => TYPES[extname(name)])
    .map((name) => name.split(sep).join('/'));
  const assets = new Map(
    await Promise.all(
      names.map(async (name): Promise<[string, Asset]> => [
        `/${name}`,
        {
          type: TYPES[extname(name)] ?? '',
          content: await readFile(join(dir, name)),
        },
      ])
    )
  );
  const index = assets.get('/index.html');
  if (index) assets.set('/', index);
  return assets;
};
