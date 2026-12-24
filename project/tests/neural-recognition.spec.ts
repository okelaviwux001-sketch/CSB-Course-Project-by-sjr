import { test, expect, type Page } from '@playwright/test';
import { btn, field, openTraining, path } from './neural-steps';
async function openFinal(p: Page) {
  await openTraining(p);
  await p.getByRole('checkbox',{name:'第 2 行'}).check();
  await btn(p,'训练一轮').click();
  await btn(p,'测试 8 张新图').click();
  await btn(p,'进入 8-7').click();
  for (const name of ['输入','隐藏','输出']) await btn(p,'添加'+name+'层').click();
  await field(p,'输入层大小').selectOption('64');
  await field(p,'输出层大小').selectOption('10');
  await btn(p,'检查并试算').click();
  await btn(p,'进入训练与手写').click();
  await expect(btn(p,'训练 10 轮')).toBeEnabled();
}
async function writeZero(p:Page) {
  const rect=(await p.locator('.nr-pad').boundingBox())!;
  for (let i=0;i<=40;i++) {
    const a=2*Math.PI*i/40;
    await p.mouse.move(rect.x+rect.width*(.5+.255*Math.sin(a)),rect.y+rect.height*(.51-.39*Math.cos(a)));
    if (!i) await p.mouse.down();
  }
  await p.mouse.up();
}
test('play 8-1 through 8-7, train, evaluate, draw, restore and return to the game', async ({page})=>{
  test.setTimeout(65000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(path+'&task=recognize');
  await expect(btn(page,'与门 AND')).toBeVisible();
  await openFinal(page);
  await expect(btn(page,'评估测试集')).toBeDisabled();
  await btn(page,'训练 10 轮').click();
  await expect(btn(page,'暂停')).toBeEnabled();
  await btn(page,'暂停').click();
  await expect(btn(page,'暂停')).toBeDisabled();
  if (await btn(page,'重新初始化').isEnabled()) await btn(page,'重新初始化').click();
  await btn(page,'训练 10 轮').click();
  await expect(page.getByText('第 10 轮',{exact:true})).toBeVisible({timeout:25000});
  await page.reload();
  await expect(page.getByText('第 10 轮',{exact:true})).toBeVisible();
  await btn(page,'评估测试集').click();
  await expect(page.getByTestId('test-score')).toHaveText('94.0%');
  await expect(page.locator('.nr-good')).toContainText('1690');
  await btn(page,'下一个错例').click();
  await expect(page.locator('.nr-miss')).toContainText('2 / 107');
  await expect(btn(page,'识别手写')).toBeDisabled();
  await writeZero(page);
  await btn(page,'撤一笔').click();
  await expect(btn(page,'识别手写')).toBeDisabled();
  await writeZero(page);
  await btn(page,'识别手写').click();
  await expect(page.locator('.nr-answer strong')).toHaveText('预测为 0');
  const preview = await page.locator('.nr-answer .nr-grid').boundingBox();
  expect(preview!.height).toBeCloseTo(preview!.width,0);
  await expect(page.locator('.nc-pass')).toContainText('第八章通关');
  await expect(page.locator('.nc-progress')).toHaveText('7 / 7 关');
  await page.screenshot({path:'work/neuron-07/手写通关.png',fullPage:true});
  for(const width of [1080,768,390,320]) {
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>Array.from(document.querySelectorAll('html,.nr-board,.nr-body,.nr-board section,.nr-tools'))
      .filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className))).toEqual([]);
    if(width===390) await page.screenshot({path:'work/neuron-07/窄屏.png',fullPage:true});
  }
  await page.setViewportSize({width:1440,height:1000});
  await btn(page,'清空').click();
  await expect(btn(page,'识别手写')).toBeDisabled();
  await btn(page,'训练 1 轮').click();
  await expect(page.getByTestId('test-score')).toHaveText('—');
  await btn(page,'恢复通关模型').click();
  await expect(page.getByTestId('test-score')).toHaveText('94.0%');
  await page.reload();
  await expect(page.locator('.nc-pass')).toContainText('第八章通关');
  await expect(page.locator('.nr-pad polyline')).toHaveCount(0);
  await page.locator('.nc-pass a').click();
  await expect(page.locator('.nc-shortcut')).toContainText('7 / 7');
  expect(errors).toEqual([]);
});
