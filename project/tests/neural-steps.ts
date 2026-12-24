import { expect, type Page } from '@playwright/test';
export const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
export const field = (p: Page, name: string) => p.getByLabel(name, { exact: true });
export const path = '/logic-workshop/?chapter=8';
export const checkPixels = '测试全部 512 种图案';
export async function openLine(p: Page) {
  await p.goto(path);
  for (const next of ['继续做或门', '进入 8-2']) {
    await btn(p, '阈值 减一').click();
    await btn(p, '测试网络').click();
    await btn(p, next).click();
  }
  await field(p, '选中神经元').selectOption('N2');
  await btn(p, '阈值 加一').click();
  await field(p, '选中神经元').selectOption('N3');
  await field(p, 'N3 输入 1 的来源').selectOption('N1');
  await field(p, 'N3 输入 2 的来源').selectOption('N2');
  await field(p, '权重 2').fill('-1');
  await btn(p, '测试网络').click();
  await btn(p, '进入 8-3').click();
  await expect(btn(p, '检测横线')).toHaveAttribute('aria-pressed', 'true');
}
export async function solveLine(p: Page) {
  for (const i of [4,5,6]) await btn(p, '权重 ' + i).click();
  await btn(p, checkPixels).click();
  await btn(p, '继续检测圆圈').click();
}
export async function fillBorder(p: Page) {
  for (let i = 1; i <= 9; i++) if (i !== 5) await btn(p, '权重 ' + i).click();
}
export async function solveRing(p: Page) {
  await btn(p, '权重 5').click({ button: 'right' });
  await btn(p, checkPixels).click();
  await expect(p.locator('.nc-pass')).toContainText('512 / 512');
}

export const check4 = '测试全部 4 个数字';
export const check6 = '测试全部 6 个数字';
export const weight = (p: Page, d: number, i: number) => btn(p, '数字 ' + d + ' 权重 ' + i);
export const threshold = (p: Page, d: number, add: boolean) => btn(p, '数字 ' + d + ' 阈值 ' + (add ? '加一' : '减一'));
export async function configure(p: Page, d: number, values: number[], start = 1) {
  for (const [i, value] of values.entries()) {
    if (value !== 0) await weight(p, d, i+start).click({ button: value === 1 ? 'left' : 'right' });
  }
}
export async function openDigits(page: Page) {
  await openLine(page);
  await solveLine(page);
  await fillBorder(page);
  await solveRing(page);
  await btn(page, '进入 8-4').click();
}
export async function solve4(page: Page) {
  await configure(page, 0, [-1,-1]);
  await threshold(page, 0, false).click();
  await configure(page, 6, [-1,1]);
  await configure(page, 8, [1,1]);
  await threshold(page, 8, true).click();
  await configure(page, 9, [1,-1]);
  await btn(page, check4).click();
  await expect(page.locator('.nc-pass')).toContainText('4 / 4');
}

export async function openTraining(page: Page) {
  await openDigits(page);
  await solve4(page);
  await btn(page, '进入 8-5').click();
  await btn(page, '像素 4').click();
  await btn(page, '像素 10').click();
  await configure(page, 0, [1,1], 3);
  await threshold(page, 0, true).click();
  await threshold(page, 0, true).click();
  await configure(page, 3, [-1,-1,-1,-1]);
  await threshold(page, 3, false).click();
  await configure(page, 5, [-1,-1,1,-1]);
  await btn(page, check6).click();
  await btn(page, '进入 8-6').click();
  await expect(btn(page, '训练一步')).toBeVisible();
}
