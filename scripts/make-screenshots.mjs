import { chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const out = 'docs/screenshots';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
await page.addInitScript(() => {
  Object.defineProperty(window, 'showDirectoryPicker', { value: undefined, configurable: true });
});
await page.goto(pathToFileURL(resolve('dist/index.html')).href);

await page.screenshot({ path: `${out}/01-setup.png`, fullPage: true });

await page.getByRole('button', { name: '以有限模式开始' }).click();
await page.getByRole('button', { name: '+ 记一条决策' }).click();
await page.locator('.form-panel textarea').nth(0).fill('团队对季度目标有分歧，需要我定方向');
await page.locator('.form-panel textarea').nth(1).fill('方案 A：冲新客户；方案 B：保老客户续约');
await page.locator('.form-panel textarea').nth(2).fill('我判断 90 天内新客户收入能超过老客户流失');
await page.screenshot({ path: `${out}/02-record.png`, fullPage: true });
await page.getByRole('button', { name: '保存到本地' }).click();

await page.locator('.card').first().click();
await page.locator('.review-panel textarea').first().fill('新客户收入达标，但老客户续约也稳住了');
await page.getByText('发生了', { exact: true }).click();
await page.locator('.review-panel select').selectOption('timing');
await page.screenshot({ path: `${out}/03-review.png`, fullPage: true });
await page.getByRole('button', { name: '保存回看' }).click();

const records = Array.from({ length: 24 }, (_, i) => ({
  id: randomUUID(),
  schemaVersion: 1,
  createdAt: new Date(2026, 0, 1 + i, 9).toISOString(),
  reviewAt: `2026-0${(i % 9) + 1}-15`,
  type: ['goal', 'delegation', 'conflict', 'performance_talk', 'project_review'][i % 5],
  context: `第 ${i + 1} 条管理决策：是否需要调整分工`,
  options: '选项 A 维持现状；选项 B 重新分配',
  expectation: {
    text: `我判断调整后交付会更稳（第 ${i + 1} 条）`,
    outcome: i % 3 === 0 ? 'will_not_happen' : 'will_happen',
    confidence: ['high', 'medium', 'low'][i % 3],
  },
  actual: '结果与预期对照已记录',
  actualHappened: i % 4 !== 0,
  attribution: ['info_gap', 'timing', 'judgment_bias', 'execution', 'external', 'other'][i % 6],
  attributionNote: null,
  reviewedAt: new Date(2026, 1, 1 + (i % 20), 10).toISOString(),
}));
const seedPath = resolve(tmpdir(), `aal-seed-${Date.now()}.json`);
await writeFile(seedPath, JSON.stringify({ schemaVersion: 1, records }, null, 2), 'utf8');

await page.getByRole('button', { name: '数据' }).click();
await page.locator('input[type="file"]').setInputFiles(seedPath);
await page.getByRole('button', { name: '回看统计' }).click();
await page.screenshot({ path: `${out}/04-stats.png`, fullPage: true });

await browser.close();
console.log('截图已写入', out);
