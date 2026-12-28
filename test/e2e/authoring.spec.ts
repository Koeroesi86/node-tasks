import { readFileSync } from 'fs';
import { button, crontab, expect, row, test } from './fixtures';

test('a schedule can be picked without writing cron', async ({ page }) => {
  crontab.write('');
  await page.goto('/');
  await button(page, 'Add job').click();

  await page.getByLabel('Start from a task').selectOption({
    label: 'Back up a server over SSH',
  });
  await page.getByLabel('Repeat').selectOption('weekly');
  await page.getByLabel('At', { exact: true }).fill('18:30');
  await button(page, 'Tue').click();
  await expect(page.getByLabel('Schedule')).toHaveValue('30 18 * * 1,2');
  await button(page, 'Save').click();

  await expect(page.getByRole('dialog')).toBeHidden();
  expect(crontab.read()).toMatch(/^30 18 \* \* 1,2 node .*ssh_backup\.js/);
});

test('a variable set in the form reaches the job', async ({ page }) => {
  crontab.write('# name: Greet\n@yearly echo "$GREETING"\n');
  await page.goto('/');

  await button(page, 'Variables').click();
  await button(page, 'Add variable').click();
  await page.getByLabel('Variable name').fill('GREETING');
  await page.getByLabel('Variable value').fill('good morning');
  await button(page, 'Save').click();
  await expect(page.getByRole('dialog')).toBeHidden();

  // Running opens the output by itself.
  await row(page, 'Greet').getByRole('button', { name: 'Run now' }).click();
  await expect(page.getByRole('dialog')).toContainText(/\d good morning/);
});

test('a variable set on a job reaches only that job', async ({ page }) => {
  crontab.write('# name: Greet\n@yearly echo "[$GREETING]"\n');
  await page.goto('/');

  await row(page, 'Greet').getByRole('button', { name: 'Edit' }).click();
  await button(page, 'Add variable').click();
  await page.getByLabel('Variable name').fill('GREETING');
  await page.getByLabel('Variable value').fill("it's me");
  await button(page, 'Save').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(crontab.read()).toContain('export GREETING=');

  await row(page, 'Greet').getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByLabel('Variable value')).toHaveValue("it's me");
  await expect(page.getByLabel('Command')).toHaveValue('echo "[$GREETING]"');
  await button(page, 'Cancel').click();

  await row(page, 'Greet').getByRole('button', { name: 'Run now' }).click();
  await expect(page.getByRole('dialog')).toContainText("[it's me]");
});

test('a copy starts from the job it was made from', async ({ page }) => {
  crontab.write('# name: Original\n@daily echo original\n');
  await page.goto('/');

  await row(page, 'Original')
    .getByRole('button', { name: 'Duplicate' })
    .click();
  await button(page, 'Save').click();

  await expect(row(page, 'copy')).toContainText('echo original');
  await page.getByLabel('Search jobs').fill('copy');
  await expect(page.getByRole('row', { name: /Original/ })).toHaveCount(1);
});

test('an earlier version can be restored', async ({ page }) => {
  crontab.write('# name: Precious\n@daily true\n');
  await page.goto('/');
  await row(page, 'Precious').getByRole('button', { name: 'Delete' }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(page.getByText('No jobs yet.')).toBeVisible();

  await button(page, 'History').click();
  // Newest first: the file without the job, then the one that had it.
  await page.getByRole('listitem').nth(1).getByRole('button').click();
  await expect(page.getByLabel('Chosen version')).toContainText('Precious');
  await button(page, 'Restore this version').click();

  await expect(row(page, 'Precious')).toBeVisible();
});

test('the file can be downloaded and uploaded', async ({ page }) => {
  crontab.write('@daily echo download-me\n');
  await page.goto('/');
  await button(page, 'History').click();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Download current').click(),
  ]);
  expect(readFileSync(await download.path(), 'utf8')).toBe(crontab.read());

  await page.getByLabel('Upload a file').setInputFiles({
    name: 'crontab',
    mimeType: 'text/plain',
    buffer: Buffer.from('@daily echo uploaded\n'),
  });
  // Shown for review first; nothing is written until it is saved.
  await expect(page.getByLabel('Crontab')).toHaveValue(
    '@daily echo uploaded\n'
  );
  expect(crontab.read()).toContain('download-me');
  await button(page, 'Save').click();
  await expect(page.getByText('echo uploaded')).toBeVisible();
});
