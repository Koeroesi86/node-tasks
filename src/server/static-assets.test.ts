import { describe, expect, it } from '@jest/globals';
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { loadAssets } from './static-assets';

describe('loadAssets', () => {
  it('maps request paths to files with their content type', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'assets-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), '<p>');
    writeFileSync(join(dir, 'assets', 'app.js'), 'js');

    const assets = await loadAssets(dir);

    expect([...assets.keys()].sort()).toEqual([
      '/',
      '/assets/app.js',
      '/index.html',
    ]);
    expect(assets.get('/')).toEqual({
      type: 'text/html; charset=utf-8',
      content: Buffer.from('<p>'),
    });
    expect(assets.get('/assets/app.js')?.type).toContain('javascript');
  });
});
