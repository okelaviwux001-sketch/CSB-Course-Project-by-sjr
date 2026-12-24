import { test, expect, type Page } from '@playwright/test';
import { LAB_KEY } from '../src/neural/labModel';

const url = '/logic-workshop/?lab=neuron';
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true });
const answers = (p: Page) => p.locator('.nl-cases-list b');
const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const list: string[] = []; errors.set(page, list);
  page.on('pageerror', e => list.push(e.message));
  page.on('console', e => { if (e.type() === 'error') list.push(e.text()); });
});
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });

test('enter through workshop, change live parameters, preserve both independent saves', async ({ page }) => {
  await page.goto('/logic-workshop/');
  await button(page, '输入 A').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('logic-workshop.v1'))).not.toBeNull();
  await page.getByRole('link', { name: '神经元实验台' }).click();
  await expect(answers(page)).toHaveText(['Y = 0','Y = 0','Y = 0','Y = 1']);
  const game = await page.evaluate(() => localStorage.getItem('logic-workshop.v1'));
  await page.waitForTimeout(350);
  await page.screenshot({ path: 'work/neuron-01/实验台.png' });
  await button(page, '阈值 减一').click();
  await expect(answers(page)).toHaveText(['Y = 0','Y = 1','Y = 1','Y = 1']);
  await expect(field(page, '输出 Y')).toHaveText('1');
  await button(page, '切换输入 A').click();
  await expect(field(page, '输出 Y')).toHaveText('0');
  await button(page, '输入 A=1 B=1').click();
  await field(page, '权重 1').fill('-0.5');
  await field(page, '权重 1').press('Enter');
  await expect(page.locator('.nl-expression')).toContainText('= 0.5');
  await expect(field(page, '输出 Y')).toHaveText('0');
  await field(page, '阈值').fill('0.5');
  await field(page, '阈值').press('Enter');
  await expect(field(page, '输出 Y')).toHaveText('1');
  await button(page, '撤销').click();
  await expect(field(page, '输出 Y')).toHaveText('0');
  await button(page, '重做').click();
  await expect(field(page, '输出 Y')).toHaveText('1');
  await field(page, '阈值').fill('Infinity');
  await expect(page.getByRole('alert')).toBeVisible();
  await field(page, '阈值').blur();
  await expect(field(page, '阈值')).toHaveValue('0.5');
  await page.reload();
  await expect(field(page, '权重 1')).toHaveValue('-0.5');
  await expect(field(page, '阈值')).toHaveValue('0.5');
  expect(await page.evaluate(() => localStorage.getItem('logic-workshop.v1'))).toBe(game);
  await page.getByRole('link', { name: '返回工坊' }).click();
  await expect(page.getByTestId('progress-count')).toContainText('56');
  await expect(page.locator('[aria-label="输入 A"]').first()).toBeVisible();
});

test('wire by dragging and selecting sources, reject cycles and recover from deletions', async ({ page }) => {
  await page.goto(url);
  await button(page, '添加神经元').click();
  await expect(field(page, '选中神经元')).toHaveValue('N2');
  await page.waitForTimeout(300);
  await field(page, 'N1 输出端').dragTo(field(page, 'N2 输入端 1'));
  await expect(field(page, 'N2 输入 1 的来源')).toHaveValue('N1');
  await field(page, 'N2 输入 2 的来源').selectOption('A');
  await field(page, '输出 Y 的来源').selectOption('N2');
  await expect(field(page, '输出 Y')).toHaveText('1');
  await field(page, '选中神经元').selectOption('N1');
  await field(page, 'N1 输入 1 的来源').selectOption('N2');
  await expect(page.getByRole('alert')).toContainText('回路');
  await expect(field(page, 'N1 输入 1 的来源')).toHaveValue('A');
  await button(page, '关闭提示').click();
  await button(page, '添加输入端').click();
  await expect(field(page, '输出 Y')).toHaveText('—');
  await button(page, '删除输入端 3').click();
  await expect(field(page, '输出 Y')).toHaveText('1');
  await button(page, '删除神经元 N1').click();
  await expect(field(page, '输出 Y')).toHaveText('—');
  await button(page, '撤销').click();
  await expect(field(page, '输出 Y')).toHaveText('1');
  await button(page, '恢复示例').click();
  await expect(answers(page)).toHaveText(['Y = 0','Y = 0','Y = 0','Y = 1']);
  await button(page, '撤销').click();
  await expect(field(page, '输出 Y 的来源')).toHaveValue('N2');
});

test('assemble a three-neuron network using the parameter panel', async ({ page }) => {
  await page.goto(url);
  await field(page, '阈值').fill('1');
  for (const id of ['N2', 'N3']) {
    await button(page, '添加神经元').click();
    await field(page, id + ' 输入 1 的来源').selectOption(id === 'N2' ? 'A' : 'N1');
    await field(page, id + ' 输入 2 的来源').selectOption(id === 'N2' ? 'B' : 'N2');
    if (id === 'N2') {
      await field(page, '权重 1').fill('-1');
      await field(page, '权重 2').fill('-1');
    }
    await field(page, '阈值').fill(id === 'N2' ? '-1' : '2');
  }
  await field(page, '输出 Y 的来源').selectOption('N3');
  await expect(answers(page)).toHaveText(['Y = 0','Y = 1','Y = 1','Y = 0']);
  await page.reload();
  await expect(answers(page)).toHaveText(['Y = 0','Y = 1','Y = 1','Y = 0']);
});

test('dragging is reversible, disconnecting by double click leaves a missing value', async ({ page }) => {
  await page.goto(url);
  const n = page.locator('.nl-cell-head');
  await expect(n).toBeVisible();
  await page.waitForTimeout(350);
  const before = (await n.boundingBox())!;
  await page.mouse.move(before.x + 40, before.y + 14);
  await page.mouse.down();
  await page.mouse.move(before.x + 105, before.y + 60, { steps: 12 });
  await page.mouse.up();
  await expect.poll(async () => (await n.boundingBox())!.x).toBeGreaterThan(before.x + 40);
  await button(page, '撤销').click();
  await expect.poll(async () => Math.abs((await n.boundingBox())!.x - before.x)).toBeLessThan(2);
  await page.locator('.react-flow__edge[data-id="Y-0"] .react-flow__edge-interaction').dblclick();
  await expect(field(page, '输出 Y')).toHaveText('—');
  await button(page, '撤销').click();
  await expect(field(page, '输出 Y 的来源')).toHaveValue('N1');
});

test('no overflow on a narrow screen', async ({ page }) => {
  await page.goto(url);
  await expect(answers(page)).toHaveCount(4);
  for (const width of [1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    await button(page, '阈值 减一').click();
    await button(page, '阈值 加一').click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width === 390) await page.screenshot({ path: 'work/neuron-01/窄屏.png', fullPage: true });
  }
});

test('broken draft is not overwritten', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '{broken'), LAB_KEY);
  await page.goto(url);
  await expect(page.getByRole('alert')).toContainText('本次修改');
  await button(page, '阈值 加一').click();
  expect(await page.evaluate(key => localStorage.getItem(key), LAB_KEY)).toBe('{broken');
});
