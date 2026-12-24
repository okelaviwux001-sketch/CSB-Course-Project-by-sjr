import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { mainLevels as levels } from '../src/levels';
import { createCircuit } from '../src/model';
import { referenceCircuit } from './fixtures';
import { architectureLibrary } from '../src/architectureCircuits';

test.setTimeout(120_000);
async function start(page: Page) {
  await page.goto('/'); await page.evaluate(() => localStorage.clear()); await page.reload();
}
async function importAt(page: Page, id: number) {
  const state = { version: 5, currentLevel: id, library: architectureLibrary(),
    circuits: Object.fromEntries(levels.map(l => [l.id, l.id <= id ? referenceCircuit(l.id) : createCircuit(l.id)])),
    proofs: Object.fromEntries(levels.filter(l => l.id < id).map(l => [l.id, referenceCircuit(l.id)])),
    inputs: Object.fromEntries(levels.map(l => [l.id, Object.fromEntries(l.inputs.map(n => [n, 0]))])) };
  await page.locator('input[type=file]').setInputFiles({ name: 'layout.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)) });
  await expect(page.getByRole('status')).toContainText('存档已导入', { timeout: 90_000 });
}
async function snapshotSave(page: Page) {
  const event = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出存档', exact: true }).click();
  return JSON.parse(await readFile((await (await event).path())!, 'utf8'));
}

test('hidden outputs still fail judging and display preferences do not change saves', async ({ page }) => {
  await start(page);
  const before = await snapshotSave(page);
  await page.locator('.signal-picker summary').click();
  await page.getByRole('checkbox', { name: '输出 Y', exact: true }).uncheck();
  await page.getByRole('checkbox', { name: '输入 A', exact: true }).uncheck();
  await expect(page.locator('.test-table-wrap th')).toHaveText(['用例', '结果']);
  await page.getByRole('button', { name: '测试电路', exact: true }).click();
  await expect(page.getByTestId('test-feedback')).toContainText('实际 X');
  await expect(page.locator('.test-table-wrap .fail')).toHaveCount(2);
  expect(await snapshotSave(page)).toEqual(before);
  await page.getByRole('button', { name: '显示全部', exact: true }).click();
  await expect(page.locator('.test-table-wrap th')).toHaveText(['用例', 'A', '期望 Y', '实际 Y', '结果']);
});

test('output pairs filter together, sticky keys stay visible, controls wrap at narrow widths', async ({ page }) => {
  await start(page); await importAt(page, 10);
  await page.locator('.signal-picker summary').click();
  await page.getByRole('checkbox', { name: '输出 Y0', exact: true }).uncheck();
  await expect(page.locator('.test-table-wrap th')).toHaveText(['用例', 'A', 'S', '期望 Y1', '实际 Y1', '结果']);
  await page.getByRole('button', { name: '测试电路', exact: true }).click();
  await expect(page.getByTestId('test-feedback')).toContainText('全部通过');
  await page.getByRole('button', { name: '显示全部', exact: true }).click();
  await page.locator('.signal-picker summary').click();
  for (const width of [1440, 1280, 1000, 760, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const bad = await page.locator('.editor-toolbar button').evaluateAll(buttons => buttons.filter(button => {
      const r = button.getBoundingClientRect(); const toolbar = button.closest('.editor-toolbar')!.getBoundingClientRect();
      return r.width > 0 && (r.left < 0 || r.right > innerWidth + 1 || r.bottom > toolbar.bottom + 1);
    }).length);
    expect(bad).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const wrap = page.locator('.test-table-wrap');
    await wrap.evaluate(el => { el.scrollLeft = el.scrollWidth; });
    const bounds = await wrap.boundingBox();
    for (const key of [page.locator('.test-table-wrap th').first(), page.locator('.test-table-wrap th').last()]) {
      const b = (await key.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(bounds!.x - 1);
      expect(b.x + b.width).toBeLessThanOrEqual(bounds!.x + bounds!.width + 1);
    }
    if ([1000, 390].includes(width)) await page.screenshot({ path: `work/coursework-part2/改进后-${width}.png` });
  }
  // Equivalent CSS viewport of a 1440x1000 window at 200% browser zoom.
  await page.setViewportSize({ width: 720, height: 500 });
  await page.getByRole('button', { name: '测试电路', exact: true }).click();
  // On narrow screens the existing judge opens the task drawer after completion.
  await expect(page.getByRole('button', { name: '关闭任务', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '关闭任务', exact: true }).click();
  await page.locator('.signal-picker summary').click();
  await page.getByRole('checkbox', { name: '输出 Y1', exact: true }).uncheck();
  await page.screenshot({ path: 'work/coursework-part2/缩放等效视口720.png' });
});

test('temporal filtering preserves scenarios, cycles, waveform and full judge coverage', async ({ page }) => {
  await start(page); await importAt(page, 26);
  const before = await page.locator('.test-panel-heading .muted').innerText();
  await page.locator('.signal-picker summary').click();
  const checkbox = page.locator('.signal-options fieldset').last().getByRole('checkbox').first();
  await checkbox.uncheck();
  await expect(page.locator('.test-table-wrap th')).toContainText(['用例', '场景', '沿 / 周期']);
  await page.getByRole('button', { name: '测试电路', exact: true }).click();
  await expect(page.getByTestId('test-feedback')).toContainText('全部通过');
  expect(await page.locator('.test-panel-heading .muted').innerText()).toBe(before);
  await page.getByRole('button', { name: '波形记录', exact: true }).click();
  await expect(page.locator('.signal-picker')).toHaveCount(0);
  await page.getByRole('button', { name: '测试序列', exact: true }).click();
  await page.locator('.signal-picker summary').click();
  await expect(page.locator('.signal-options fieldset').last().getByRole('checkbox').first()).not.toBeChecked();
  await page.screenshot({ path: 'work/coursework-part2/时序筛选.png' });
});
