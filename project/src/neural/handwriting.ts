export type Split = 'train' | 'test';
export type HandSample = { pixels: number[]; label: number };
export const sizes = { train: 3823, test: 1797 };
const paths = {
  train: new URL('./data/optdigits.tra', import.meta.url),
  test: new URL('./data/optdigits.tes', import.meta.url),
};
const distribution = {
  train: [376,389,380,389,387,376,377,387,380,382],
  test: [178,182,177,183,181,182,181,179,174,180],
};
export function parseSamples(raw: string, split: Split): HandSample[] {
  const lines = raw.trim().split(/\r?\n/);
  if (lines.length !== sizes[split]) throw new Error('样本数量不符。');
  const counts = Array<number>(10).fill(0);
  const data = lines.map((line, i) => {
    const parts = line.split(',');
    if (parts.length !== 65 || parts.some((s, j) => !/^\d{1,2}$/.test(s) || Number(s) > (j === 64 ? 9 : 16))) {
      throw new Error('第 ' + (i+1) + ' 张数字数据损坏。');
    }
    const label = Number(parts[64]);
    counts[label]++;
    return { pixels: parts.slice(0,64).map(p => Number(p) / 16), label };
  });
  if (counts.some((n,i) => n !== distribution[split][i])) throw new Error('样本类别数量不符。');
  return data;
}

export async function loadSamples(split: Split, signal: AbortSignal) {
  const response = await fetch(paths[split], { signal });
  if (!response.ok) throw new Error('未找到本地手写数字文件。');
  return parseSamples(await response.text(), split);
}
