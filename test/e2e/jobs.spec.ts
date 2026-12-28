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
  await expect(report).toContainText('Active');

  await report.getByRole('button', { name: 'Run now' }).click();
  await report.getByRole('button', { name: 'Output' }).click();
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
