import { test, expect, type Page } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

test.setTimeout(120_000);
async function start(page: Page) { await mkdir('work/coursework-part3', { recursive: true }); await page.goto('/'); await page.evaluate(() => localStorage.clear()); await page.reload(); }
async function wire(page: Page) { await page.getByTestId('port-A-out').click(); await page.getByTestId('port-Y-in').click(); }
async function copy(page: Page, name: string) {
  await page.getByRole('button', { name: '另存为新方案', exact: true }).click();
  await page.getByLabel('方案名称', { exact: true }).fill(name);
  await page.getByRole('button', { name: '确认保存方案名称', exact: true }).click();
}
async function exported(page: Page) {
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: '导出存档', exact: true }).click();
  return readFile((await (await download).path())!, 'utf8');
}
test('two designs survive dirty switch decisions, reload and export/import without stale test results', async ({ page }) => {
  await start(page); await wire(page);
  await copy(page, '直连设计');
  await writeFile('work/coursework-part3/双方案演示-v7.json', await exported(page));
  await page.getByRole('button', { name: '测试电路', exact: true }).click();
  await expect(page.getByTestId('test-feedback')).toContainText('全部通过');
  const select = page.getByLabel('当前方案', { exact: true });
  const direct = await select.inputValue();
  await select.selectOption('default-1');
  await expect(page.locator('.react-flow__edge')).toHaveCount(0);
  await expect(page.getByTestId('test-feedback')).toContainText('等待验证');
  await wire(page);
  await select.selectOption(direct);
  await expect(page.getByRole('dialog')).toContainText('切换前处理草稿');
  await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click();
  await expect(select).toHaveValue('default-1');
  await select.selectOption(direct);
  await page.getByRole('button', { name: '放弃改动并切换', exact: true }).click();
  await select.selectOption('default-1');
  await expect(page.locator('.react-flow__edge')).toHaveCount(0);
  await wire(page);
  await select.selectOption(direct);
  await page.getByRole('button', { name: '保存当前方案后切换', exact: true }).click();
  await select.selectOption('default-1');
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  // Leave a dirty empty draft: both the saved snapshot and the draft must survive refresh.
  await page.getByRole('button', { name: '重置当前电路', exact: true }).click();
  await page.getByRole('button', { name: '确认重置', exact: true }).click();
  await expect(page.getByTestId('solution-status')).toContainText('尚未存入');
  await expect(page.locator('.save-status')).toContainText('已保存');
  await page.reload();
  await expect(page.getByTestId('solution-status')).toContainText('尚未存入', { timeout: 60_000 });
  await expect(page.locator('.react-flow__edge')).toHaveCount(0);
  const text = await exported(page); const state = JSON.parse(text);
  expect(state.version).toBe(7); expect(state.solutions[1].items).toHaveLength(2);
  expect(state.solutions[1].items[0].circuit.wires).toHaveLength(1);
  expect(state.proofs[1].wires).toHaveLength(1);
  await page.locator('input[type=file]').setInputFiles({ name: 'roundtrip.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(page.locator('.toast')).toContainText('存档已导入');
  await select.selectOption(direct);
  await page.getByRole('button', { name: '放弃改动并切换', exact: true }).click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  await page.getByRole('button', { name: '重命名方案', exact: true }).click();
  await page.getByLabel('方案名称', { exact: true }).fill('直接连接 A 与 Y');
  await page.getByRole('button', { name: '确认保存方案名称', exact: true }).click();
  await expect(select.locator('option:checked')).toHaveText('直接连接 A 与 Y');
  await page.screenshot({ path: 'work/coursework-part3/多方案桌面.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '另存为新方案', exact: true }).click();
  await expect(page.getByLabel('方案名称', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'work/coursework-part3/手机方案命名.png' });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('bad current-version imports and storage quota failures preserve the current workspace', async ({ page }) => {
  await start(page); await wire(page); await copy(page, '保留的方案');
  const before = await exported(page); const bad = JSON.parse(before); bad.solutions[1].activeId = 'missing';
  await page.locator('input[type=file]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)) });
  await expect(page.locator('.toast')).toContainText('导入失败');
  expect(await exported(page)).toBe(before);
  const oldDisk = await page.evaluate(() => localStorage.getItem('logic-workshop.v1'));
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); }; });
  await copy(page, '不会保存');
  await expect(page.locator('.toast')).toContainText('方案操作失败');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByLabel('当前方案', { exact: true }).locator('option')).toHaveCount(2);
  expect(await page.evaluate(() => localStorage.getItem('logic-workshop.v1'))).toBe(oldDisk);
  await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click();
  expect(await exported(page)).toBe(before);
});
