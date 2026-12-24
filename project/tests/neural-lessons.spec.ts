import { test, expect, type Page } from '@playwright/test';
import { courseKey } from '../src/neural/courseProgress';
import { LAB_KEY, initialDiagram } from '../src/neural/labModel';

const base = '/logic-workshop/';
const chapter = base + '?chapter=8';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const label = (page: Page, name: string) => page.getByLabel(name, { exact: true });
const results = (page: Page) => page.locator('.nl-cases-list b');
const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const list: string[] = []; errors.set(page, list);
  page.on('pageerror', e => list.push(e.message));
  page.on('console', e => { if (e.type() === 'error') list.push(e.text()); });
});
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });

async function capture(page: Page, name: string) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'work/neuron-02/' + name + '.png', fullPage: true });
}
async function and(page: Page) {
  await button(page, '阈值 减一').click();
  await button(page, '测试网络').click();
  await expect(button(page, '继续做或门')).toBeVisible();
}
async function or(page: Page) {
  await button(page, '继续做或门').click();
  await expect(label(page, '阈值')).toHaveValue('2');
  await button(page, '阈值 减一').click();
  await button(page, '测试网络').click();
  await expect(button(page, '进入 8-2')).toBeVisible();
}
async function wireXor(page: Page) {
  await label(page, '选中神经元').selectOption('N2');
  await button(page, '阈值 加一').click();
  await label(page, '选中神经元').selectOption('N3');
  await label(page, 'N3 输入 1 的来源').selectOption('N1');
  await label(page, 'N3 输入 2 的来源').selectOption('N2');
  await label(page, '权重 2').fill('-1');
  await label(page, '权重 2').press('Enter');
}

test('play both levels from the workshop, then reload, restore and revisit them', async ({ page }) => {
  await page.goto(base);
  await button(page, '输入 A').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('logic-workshop.v1'))).not.toBeNull();
  await page.evaluate(key => localStorage.setItem(key, 'free-play-sentinel'), LAB_KEY);
  await expect(button(page, '8-2 神经元的组合')).toBeDisabled();
  const link = page.getByRole('link', { name: '8-1 第一个神经元' });
  await link.scrollIntoViewIfNeeded();
  await capture(page, '目录');
  await link.click();
  const original = await page.evaluate(() => localStorage.getItem('logic-workshop.v1'));
  await expect(button(page, '8-2 神经元的组合')).toBeDisabled();
  await expect(button(page, '或门 OR')).toBeDisabled();
  await expect(page.locator('.nl-cell')).toHaveCount(1);
  await expect(button(page, '添加神经元')).toHaveCount(0);
  await expect(label(page, '阈值')).toHaveValue('3');
  await button(page, '测试网络').click();
  await expect(page.getByRole('status')).toContainText('3 / 4 通过');
  await expect(button(page, '输入 A=1 B=1')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('status')).toContainText('目标是 1，实际为 0');
  await button(page, '提示').click();
  await button(page, '下一条').click();
  await expect(page.locator('.nc-hint')).toContainText('2 / 3');
  await button(page, '收起提示').click();
  await capture(page, '与门反例');
  await and(page);
  await expect(page.locator('.nc-progress')).toHaveText('0 / 7 关');
  await or(page);
  await expect(results(page)).toHaveText(['Y = 0', 'Y = 1', 'Y = 1', 'Y = 1']);
  await expect(page.locator('.nc-progress')).toHaveText('1 / 7 关');
  await capture(page, '或门通过');
  await button(page, '进入 8-2').click();
  await expect(page.locator('.nl-cell')).toHaveCount(3);
  await expect(results(page)).toHaveText(Array(4).fill('Y = —'));
  await capture(page, '异或开局');
  await button(page, '测试网络').click();
  await expect(page.getByRole('status')).toContainText('N3 的第 1 个输入端未接线');
  await expect(label(page, '选中神经元')).toHaveValue('N3');
  await wireXor(page);
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(results(page)).toHaveText(['Y = 0', 'Y = 1', 'Y = 1', 'Y = 0']);
  await button(page, '测试网络').click();
  await expect(page.locator('.nc-progress')).toHaveText('2 / 7 关');
  const lastCell = page.locator('.react-flow__node[data-id="N3"]');
  await expect(lastCell.locator('.nl-cell-line span')).toHaveText(['N1', 'N2']);
  for (const [ab, y] of [['00','0'], ['11','0'], ['01','1'], ['10','1']]) {
    await button(page, '输入 A=' + ab[0] + ' B=' + ab[1]).click();
    await expect(label(page, '输出 Y')).toHaveText(y);
    await expect(lastCell.locator('.nl-cell-head strong')).toHaveText(y);
  }
  await capture(page, '异或通过');
  await button(page, '阈值 加一').click();
  await expect(page.getByRole('status')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.nc-progress')).toHaveText('2 / 7 关');
  await expect(results(page)).toHaveText(Array(4).fill('Y = 0'));
  await button(page, '恢复通关设计').click();
  await expect(page.getByRole('status')).toContainText('4 / 4 通过');
  await button(page, '重置本题').click();
  await expect(page.locator('.nl-cell')).toHaveCount(3);
  await expect(results(page)).toHaveText(Array(4).fill('Y = —'));
  await button(page, '撤销').click();
  await expect(results(page)).toHaveText(['Y = 0', 'Y = 1', 'Y = 1', 'Y = 0']);
  expect(await page.evaluate(key => localStorage.getItem(key), LAB_KEY)).toBe('free-play-sentinel');
  expect(await page.evaluate(() => localStorage.getItem('logic-workshop.v1'))).toBe(original);
  await page.getByRole('link', { name: '返回工坊' }).click();
  await expect(page.locator('.nc-shortcut')).toContainText('2 / 7');
  await expect(page.getByTestId('progress-count')).toHaveText('0 / 56');
  await page.getByRole('link', { name: '8-2 神经元的组合' }).click();
  await expect(page.locator('.nc-progress')).toHaveText('2 / 7 关');
  await expect(results(page)).toHaveText(['Y = 0', 'Y = 1', 'Y = 1', 'Y = 0']);
  await expect(label(page, '输出 Y')).toHaveText('1');
});

test('guard direct links, carry a non-standard AND into OR, keep the two drafts separate', async ({ page }) => {
  await page.goto(chapter + '&task=xor');
  await expect(button(page, '与门 AND')).toHaveAttribute('aria-pressed', 'true');
  await label(page, '权重 1').fill('1.5');
  await label(page, '权重 2').fill('1.5');
  await button(page, '测试网络').click();
  await button(page, '继续做或门').click();
  await expect(label(page, '权重 1')).toHaveValue('1.5');
  await label(page, '阈值').fill('1.5');
  await button(page, '与门 AND').click();
  await expect(label(page, '阈值')).toHaveValue('3');
  await page.goto(chapter + '&task=xor');
  await expect(button(page, '或门 OR')).toHaveAttribute('aria-pressed', 'true');
  await expect(label(page, '阈值')).toHaveValue('1.5');
  await button(page, '测试网络').click();
  await expect(button(page, '进入 8-2')).toBeEnabled();
});

test('mobile layout, hints, and full XOR solve at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(chapter);
  await and(page); await or(page);
  await button(page, '进入 8-2').click();
  await button(page, '提示').click();
  for (const width of [1024, 760, 320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await button(page, '收起提示').click();
  await wireXor(page);
  await button(page, '测试网络').click();
  await expect(page.locator('.nc-progress')).toHaveText('2 / 7 关');
  await capture(page, '异或窄屏');
});

test('a forged proof and broken draft never unlock a lesson or overwrite the originals', async ({ page }) => {
  await page.goto(base);
  const key = courseKey('and', 'proof');
  const record = JSON.stringify(initialDiagram());
  const draftKey = courseKey('and','draft');
  await page.evaluate(({ key, record, draftKey }) => {
    localStorage.setItem(key, record);
    localStorage.setItem(draftKey, '{invalid');
  }, { key: courseKey('or', 'proof'), record, draftKey });
  await page.goto(chapter + '&task=xor');
  await expect(page.getByRole('alert')).toContainText('无法读取');
  await expect(button(page, '或门 OR')).toBeDisabled();
  await expect(button(page, '8-2 神经元的组合')).toBeDisabled();
  await and(page);
  expect(await page.evaluate(k => localStorage.getItem(k), draftKey)).toBe('{invalid');
  expect(await page.evaluate(k => localStorage.getItem(k), key)).not.toBeNull();
});

test('local storage failure is visible but does not block in-session progression', async ({ page }) => {
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('quota'); }; });
  await page.goto(chapter);
  await expect(page.getByRole('alert')).toContainText('保存失败');
  await and(page); await or(page);
  await button(page, '进入 8-2').click();
  await expect(page.locator('.nl-cell')).toHaveCount(3);
});
