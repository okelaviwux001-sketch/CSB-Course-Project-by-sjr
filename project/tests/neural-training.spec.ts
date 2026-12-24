import { test, expect } from '@playwright/test';
import { btn, openTraining, path } from './neural-steps';

test('learn from mistakes, stop, reload, classify new samples and restore the solution', async ({ page }) => {
  test.setTimeout(65000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(path + '&task=train');
  await expect(btn(page, '与门 AND')).toBeVisible();
  await openTraining(page);
  const steps = page.getByTestId('steps');
  const check = btn(page, '测试 8 张新图');
  await btn(page,'训练一步').click();
  await expect(page.getByTestId('update')).toContainText('猜成 5，答案是 3');
  await expect(page.getByTestId('update')).toContainText('阈值从 0 变为 1');
  await btn(page,'训练一轮').click();
  await check.click();
  await expect(page.locator('.nc-miss')).toContainText('新图 4 / 8');
  await page.screenshot({ path:'work/neuron-05/只看横线.png', fullPage:true });
  await btn(page,'连续训练').click();
  await expect(steps).not.toContainText('12 步');
  await btn(page,'暂停训练').click();
  const state = await steps.textContent();
  await page.reload();
  await expect(steps).toHaveText(state!);
  const row = page.getByRole('checkbox', { name:'第 2 行' });
  await row.check();
  await expect(steps).toContainText('0 轮 · 0 步');
  await btn(page,'撤销').click();
  await expect(steps).toHaveText(state!);
  await btn(page,'重做').click();
  await btn(page,'训练一步').click();
  await page.screenshot({path:'work/neuron-05/学习一步.png',fullPage:true});
  await btn(page,'连续训练').click();
  await expect(btn(page,'连续训练')).toBeDisabled({timeout: 8000});
  await expect(steps).toContainText('1 轮 · 12 步');
  await check.click();
  await expect(page.locator('.nc-pass')).toContainText('8 张新图全部正确');
  await expect(page.locator('.nt-results .nt-positive')).toHaveCount(8);
  await page.screenshot({path:'work/neuron-05/训练通过.png',fullPage:true});
  await btn(page,'重置本题').click();
  await page.reload();
  await btn(page,'恢复通关设计').click();
  await expect(row).toBeChecked();
  await expect(page.locator('.nc-pass')).toBeVisible();
  for (const width of [1060, 768, 390, 320]) {
    await page.setViewportSize({ width, height:844 });
    expect(await page.evaluate(() => ['html','.nv-body','.nt-panels'].every(sel => {
      const element = document.querySelector(sel)!;
      return element.scrollWidth <= element.clientWidth + 1;
    }))).toBe(true);
    if (width === 390) await page.screenshot({path:'work/neuron-05/窄屏.png',fullPage:true});
  }
  expect(errors).toEqual([]);
});
