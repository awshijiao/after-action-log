import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('构建产物可在完全离线状态完成记录与回看', async ({ page, context }) => {
  const external: string[] = [];
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('file:') || url.startsWith('data:') || url.startsWith('blob:')) {
      return route.continue();
    }
    external.push(url);
    return route.abort();
  });

  await page.addInitScript(() => {
    Object.defineProperty(window, 'showDirectoryPicker', { value: undefined, configurable: true });
  });

  await page.goto(pathToFileURL(resolve('dist/index.html')).href);

  await expect(page.getByText('管理决策回看本', { exact: true }).first()).toBeVisible();
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("connect-src 'none'");
  expect(external).toEqual([]);

  await page.getByRole('button', { name: '以有限模式开始' }).click();
  await page.getByRole('button', { name: '+ 记一条决策' }).click();

  await page.locator('.form-panel textarea').nth(0).fill('团队目标分歧，需要定方向');
  await page.locator('.form-panel textarea').nth(1).fill('方案 A 激进，方案 B 保守');
  await page.locator('.form-panel textarea').nth(2).fill('我判断目标能在 90 天内达成');
  await page.getByRole('button', { name: '保存到本地' }).click();

  await expect(page.getByText('已保存到本地。')).toBeVisible();
  await expect(page.locator('.card').first()).toBeVisible();

  await page.locator('.card').first().click();
  await page.locator('.review-panel textarea').first().fill('实际按期达成');
  await page.getByText('发生了', { exact: true }).click();
  await page.getByRole('button', { name: '保存回看' }).click();

  await expect(page.getByText('回看已保存。')).toBeVisible();
  expect(external).toEqual([]);
});
