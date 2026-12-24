import { test, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
test.setTimeout(120000);
test('completes B F C through public judging, compares parity designs and restores independent progress',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');
 for(const title of ['四位奇偶校验','十进制循环计数器','四位大小比较器'])await expect(page.getByRole('button',{name:`扩展练习 ${title}`,exact:true})).toBeDisabled();
 const demo=JSON.parse(await readFile('work/coursework-part7/BFC演示-v7.json','utf8'));demo.extensionProofs={};
 await page.locator('input[type=file]').setInputFiles({name:'demo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(demo))});
 await expect(page.locator('.toast')).toContainText('存档已导入');
 for(const [id,title,count] of [[1001,'四位奇偶校验','16 / 16'],[1002,'十进制循环计数器','381 / 381'],[1003,'四位大小比较器','256 / 256']] as const){
  await page.getByRole('button',{name:`扩展练习 ${title}`,exact:true}).click();
  await page.getByRole('button',{name:'测试电路',exact:true}).click();
  await expect(page.getByTestId('test-feedback')).toHaveClass(/passed/);
  await expect(page.getByTestId('test-feedback')).toContainText(count);
  await expect(page.getByTestId('progress-count')).toHaveText('26 / 56');
  if(id===1001){await page.getByRole('button',{name:'比较已保存方案',exact:true}).click();await page.getByRole('button',{name:'开始比较',exact:true}).click();await expect(page.getByTestId('comparison-status')).toContainText('2 / 2');await expect(page.locator('.comparison-table')).toContainText('Δ -2');}
  await page.getByRole('button',{name:'适应画布',exact:true}).click();
  await page.waitForTimeout(250);
  await page.screenshot({path:`work/coursework-part7/${id}-${title}.png`});
 }
 await expect(page.getByTestId('extension-progress')).toContainText('3 / 3');
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'导出存档',exact:true}).click();
 const text=await readFile((await(await download).path())!,'utf8');await writeFile('work/coursework-part7/BFC界面通关-v7.json',text);
 const saved=JSON.parse(text);expect(Object.keys(saved.extensionProofs)).toEqual(['1001','1002','1003']);expect(saved.solutions[1001].items).toHaveLength(2);
 await page.reload();await expect(page.getByTestId('extension-progress')).toContainText('3 / 3');
 await expect(page.getByTestId('progress-count')).toHaveText('26 / 56');
 await page.locator('input[type=file]').setInputFiles({name:'roundtrip.json',mimeType:'application/json',buffer:Buffer.from(text)});await expect(page.locator('.toast')).toContainText('存档已导入');
 expect(errors).toEqual([]);
});
