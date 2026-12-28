import { expect, test as base, type Page } from '@playwright/test';
import { readFileSync } from 'fs';
import { join } from 'path';
import { replaceFile } from '../support/server';
import { CRONTAB_DIR } from './environment';

const file = join(CRONTAB_DIR, 'crontab');

/** The crontab as someone with shell access sees it. */
export const crontab = {
  read: () => readFileSync(file, 'utf8'),
  write: (content: string) => replaceFile(file, content),
};

export const row = (page: Page, name: string) =>
  page.getByRole('row', { name: new RegExp(name) });

export const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

/** Every test also fails on script errors and blocked content. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (message.text().includes('Content Security Policy'))
        problems.push(message.text());
    });
    await use(page);
    expect(problems).toEqual([]);
  },
});

export { expect };
