import { button, crontab, expect, row, test } from './fixtures';

test('a file supercronic rejects stays in the editor', async ({ page }) => {
  crontab.write('@daily true\n');
  await page.goto('/');

  await button(page, 'Edit file').click();
  await page.getByLabel('Crontab').fill('99 * * * * true\n');
  await button(page, 'Save').click();

  await expect(page.getByRole('dialog')).toContainText('Not saved');
  await expect(page.getByLabel('Crontab')).toHaveValue('99 * * * * true\n');
  expect(crontab.read()).toBe('@daily true\n');
});

test('an open form does not overwrite an edit made by hand', async ({
  page,
}) => {
  crontab.write('# name: Shared\n@daily true\n');
  await page.goto('/');
  await row(page, 'Shared').getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Command').fill('echo from-the-form');

  crontab.write('# name: Shared\n@daily echo by-hand\n');
  // Long enough for the page to have reloaded the file behind the dialog.
  await page.waitForResponse('**/api/crontab');
  await button(page, 'Save').click();

  await expect(page.getByRole('dialog')).toContainText(
    'changed in the meantime'
  );
  expect(crontab.read()).toContain('echo by-hand');
});

test('the open page follows the file and the scheduler', async ({ page }) => {
  crontab.write('@daily true\n');
  await page.goto('/');
  await expect(page.getByText('Scheduler running')).toBeVisible();

  crontab.write('not a crontab\n');
  await expect(page.getByText('No jobs are running')).toBeVisible({
    timeout: 15_000,
  });

  crontab.write('# name: Repaired\n@daily true\n');
  await expect(row(page, 'Repaired')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('No jobs are running')).toBeHidden({
    timeout: 15_000,
  });
});
