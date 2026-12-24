import { test, expect, type Page } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { comparisonDemo } from './comparison-fixtures';
import type { Workspace } from '../src/storage';
import { defaultSolutions, updateSolution } from '../src/solutions';
import { referenceCircuit } from './fixtures';
import { architectureLibrary } from '../src/architectureCircuits';

test.setTimeout(120_000);
async function load(page: Page, workspace: Workspace) {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({ name: 'compare.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(workspace)) });
  await expect(page.locator('.toast')).toContainText('存档已导入', { timeout: 90_000 });
}
async function exported(page: Page) {
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: '导出存档', exact: true }).click();
  return readFile((await (await download).path())!, 'utf8');
}
async function open(page: Page) { await page.getByRole('button', { name: '比较已保存方案', exact: true }).click(); }
async function run(page: Page, count = '2 / 2') {
  await page.getByRole('button', { name: '开始比较', exact: true }).click();
  await expect(page.getByTestId('comparison-status')).toContainText(`比较完成：${count}`, { timeout: 60_000 });
}
test('compares valid saved designs, excludes wrong designs and preserves the whole save on desktop/mobile', async ({ page }) => {
  await mkdir('work/coursework-part5', { recursive: true });
  const demo = comparisonDemo(true); await load(page, demo);
  const before = await exported(page);
  await open(page);
  await page.getByRole('checkbox', { name: /未完成设计/ }).check();
  await run(page, '2 / 3');
  const table = page.getByRole('region', { name: '方案比较结果，可横向滚动' });
  const serial = table.locator('tbody tr').nth(0), balanced = table.locator('tbody tr').nth(1);
  await expect(serial).toContainText('16 / 16 通过'); await expect(balanced).toContainText('Δ -1');
  await expect(table.locator('tbody tr').nth(2)).toContainText('不参与比较');
  await expect(table.locator('tbody tr').nth(2)).toContainText('实际 X');
  expect(await exported(page)).toBe(before);
  await page.screenshot({ path: 'work/coursework-part5/桌面方案比较.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await table.evaluate(element => { element.scrollLeft = element.scrollWidth; });
  await page.screenshot({ path: 'work/coursework-part5/手机方案比较.png' });
  await page.getByRole('button', { name: '收起方案比较', exact: true }).click();
  await page.getByRole('button', { name: '查看任务', exact: true }).click();
  await page.getByRole('button', { name: '关闭任务', exact: true }).click();
  await open(page); await expect(page.getByTestId('comparison-status')).toContainText('比较完成');
  const cleanDemo = comparisonDemo(false);
  await writeFile('work/coursework-part5/第13关双正确方案-v7.json', JSON.stringify(cleanDemo, null, 2));
});
test('keeps results for layout-only snapshot changes and invalidates a newly saved design', async ({ page }) => {
  await load(page, comparisonDemo()); await open(page); await run(page);
  const layout = JSON.parse(await exported(page));
  layout.solutions[13].items[0].circuit.nodes.forEach((node: { position: { x: number } }) => { node.position.x += 20; });
  await page.locator('input[type=file]').setInputFiles({ name: 'layout-only.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(layout)) });
  await expect(page.locator('.toast')).toContainText('存档已导入');
  await expect(page.getByTestId('comparison-status')).toContainText('比较完成');
  await page.getByRole('button', { name: '添加 NOT', exact: true }).click();
  await expect(page.locator('.comparison-notice')).toContainText('本次比较不包含');
  await expect(page.getByTestId('comparison-status')).toContainText('比较完成');
  await page.getByRole('button', { name: '保存当前方案', exact: true }).click();
  await expect(page.getByTestId('comparison-status')).toContainText('结果已过期');
  await expect(page.locator('.comparison-table')).toHaveCount(0);
  await run(page);
  await expect(page.locator('.comparison-table tbody tr').nth(1)).toContainText('Δ +1');
  await page.reload();
  await expect(page.getByRole('button', { name: '比较已保存方案', exact: true })).toBeEnabled();
  await open(page); await expect(page.locator('.comparison-table')).toHaveCount(0);
});
test('cancels an independent worker and ignores delayed replies after selection/save changes', async ({ page }) => {
  // Delay delivery of actual worker results, even after termination, to exercise stale-response guards.
  await page.addInitScript(() => {
    const Original = window.Worker;
    window.Worker = class extends Original {
      set onmessage(handler: ((this: Worker, event: MessageEvent) => unknown) | null) {
        super.onmessage = event => {
          if (event.data.result?.modelVersion) setTimeout(() => handler?.call(this, event), 700);
          else handler?.call(this, event);
        };
      }
    };
  });
  await load(page, comparisonDemo()); await open(page);
  await page.getByRole('button', { name: '开始比较', exact: true }).click();
  await expect(page.getByTestId('comparison-status')).toContainText('正在后台');
  await page.getByRole('button', { name: '取消比较', exact: true }).click();
  await expect(page.getByTestId('comparison-status')).toContainText('已取消');
  await page.waitForTimeout(900); await expect(page.locator('.comparison-table')).toHaveCount(0);
  await page.getByRole('button', { name: '开始比较', exact: true }).click();
  await page.getByRole('button', { name: '添加 NOT', exact: true }).click();
  await page.getByRole('button', { name: '保存当前方案', exact: true }).click();
  await expect(page.getByTestId('comparison-status')).toContainText('已取消');
  await page.waitForTimeout(900); await expect(page.locator('.comparison-table')).toHaveCount(0);
  await run(page);
  await page.getByRole('checkbox', { name: /平衡OR设计/ }).uncheck();
  await expect(page.getByRole('button', { name: '开始比较', exact: true })).toBeDisabled();
  await expect(page.locator('.comparison-table')).toHaveCount(0);
});
