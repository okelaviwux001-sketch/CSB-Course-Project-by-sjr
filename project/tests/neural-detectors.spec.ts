import { test, expect } from '@playwright/test';
import { btn, path, checkPixels, openLine, solveLine, fillBorder, solveRing } from './neural-steps';

test('complete 8-1 through 8-3, find a false positive, recover a saved kernel', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await openLine(page);
  await expect(btn(page, '检测圆圈')).toBeDisabled();
  await btn(page, checkPixels).click();
  await expect(page.locator('.nc-miss')).toContainText('448 / 512');
  await btn(page, '下一个错例').click();
  await btn(page, '横线').click();
  await btn(page, '像素 4').click();
  await expect(page.locator('.nv-good')).toBeVisible();
  await btn(page, '横线').click();
  await solveLine(page);
  await fillBorder(page);
  await btn(page, checkPixels).click();
  await expect(page.locator('.nc-miss')).toContainText('511 / 512');
  await expect(page.locator('.nv-black')).toHaveCount(9);
  await page.screenshot({ path: 'work/neuron-03/实心错例.png', fullPage: true });
  await solveRing(page);
  await btn(page, '圆圈').click();
  await expect(page.getByTestId('pixel-value')).toHaveText('1');
  await page.screenshot({ path: 'work/neuron-03/圆圈通过.png', fullPage: true });
  await page.reload();
  await expect(page.locator('.nc-pass')).toBeVisible();
  await btn(page, '重置本题').click();
  await expect(page.getByTestId('pixel-value')).toHaveText('0');
  await btn(page, '恢复通关设计').click();
  await expect(page.getByTestId('pixel-value')).toHaveText('1');
  await btn(page, '实心').click();
  await expect(page.getByTestId('pixel-value')).toHaveText('0');
  for (const width of [750,390,320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 390) await page.screenshot({ path: 'work/neuron-03/窄屏.png', fullPage: true });
  }
  await btn(page, '检测横线').click();
  await expect(page.locator('.nc-pass')).toBeVisible();
  expect(errors).toEqual([]);
});
test('direct link cannot skip 8-2 and unsolved detector drafts survive reopening', async ({page}) => {
  await page.goto(path + '&task=ring');
  await expect(btn(page, '与门 AND')).toBeVisible();
  await openLine(page);
  await btn(page, '权重 5').click();
  await page.reload();
  await expect(btn(page, '权重 5')).toHaveText('+1');
  await btn(page, '权重 5').click();
  await btn(page, '撤销').click();
  await expect(btn(page, '权重 5')).toHaveText('+1');
  await btn(page, '重做').click();
  await expect(btn(page, '权重 5')).toHaveText('−1');
  await page.goto(path + '&task=ring');
  await expect(btn(page, '检测圆圈')).toBeDisabled();
});
