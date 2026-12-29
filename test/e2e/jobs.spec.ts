import { button, crontab, expect, row, test } from './fixtures';

test('a job added in the form is scheduled and shows its output', async ({
  page,
}) => {
  crontab.write('');
  await page.goto('/');

  await button(page, 'Add job').click();
  await page.getByLabel('Name (optional)').fill('Ticker');
  await page.getByLabel('Schedule').fill('*/2 * * * * * *');
  await page.getByLabel('Command').fill('echo from-the-schedule');
  await button(page, 'Save').click();
  await expect(page.getByRole('dialog')).toBeHidden();

  await row(page, 'Ticker').getByRole('button', { name: 'Output' }).click();
  await expect(page.getByRole('dialog')).toContainText(/\d from-the-schedule/);
});

test('a job can be changed, paused, resumed, run and deleted', async ({
  page,
}) => {
  crontab.write('# keep me\n# name: Report\n@yearly echo old\n');
  await page.goto('/');
  const report = row(page, 'Report');

  await report.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Command').fill('echo new-report');
  await button(page, 'Save').click();
  await expect(report).toContainText('echo new-report');

  await report.getByRole('button', { name: 'Pause' }).click();
  await expect(report).toContainText('Paused');
  expect(crontab.read()).toContain('# paused\n#@yearly echo new-report\n');

  await report.getByRole('button', { name: 'Resume' }).click();
  await expect(report).not.toContainText('Paused');

  await report.getByRole('button', { name: 'Run now' }).click();
  await expect(page.getByRole('dialog')).toContainText(/\d new-report/);
  await page.keyboard.press('Escape');

  await report.getByRole('button', { name: 'Delete' }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(page.getByText('No jobs yet.')).toBeVisible();
  expect(crontab.read()).toBe('# keep me\n');
});

test('editing a job keeps its output, in a wrapping command field', async ({
  page,
}) => {
  crontab.write('# name: Keeper\n@yearly echo before-the-edit\n');
  await page.goto('/');
  const keeper = row(page, 'Keeper');
  await keeper.getByRole('button', { name: 'Run now' }).click();
  await expect(page.getByRole('dialog')).toContainText('job succeeded');
  await page.keyboard.press('Escape');

  await keeper.getByRole('button', { name: 'Edit' }).click();
  const command = page.getByLabel('Command');
  const oneLine = (await command.boundingBox())?.height ?? 0;
  await command.fill(`echo ${'a-long-argument '.repeat(12)}`);
  expect((await command.boundingBox())?.height).toBeGreaterThan(oneLine);
  // Enter saves; a crontab command cannot hold a line break.
  await command.press('Enter');
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(crontab.read()).toMatch(/^@yearly echo (a-long-argument ?){12}$/m);

  await keeper.getByRole('button', { name: 'Output' }).click();
  await expect(page.getByRole('dialog')).toContainText(/\d before-the-edit/);
});
