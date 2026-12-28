import { crontab, expect, row, test } from './fixtures';

test.use({ viewport: { width: 390, height: 800 } });

test('every action is reachable on a phone without sideways scrolling', async ({
  page,
}) => {
  crontab.write(
    '# name: Long\n@daily node /data/dist/tasks/a_rather_long_task_name.js "192.168.2.1"\n'
  );
  await page.goto('/');

  for (const name of [
    'Run now',
    'Output',
    'Edit',
    'Pause',
    'Duplicate',
    'Delete',
  ])
    await expect(
      page.getByRole('button', { name, exact: true })
    ).toBeInViewport();
  await expect(row(page, 'Long')).toBeVisible();
  const overflow = await page
    .locator('[data-slot=table-container]')
    .evaluate((table) => table.scrollWidth - table.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
