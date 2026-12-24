import { epoch, type ModelState } from './recognition';
import type { HandSample } from './handwriting';

self.onmessage = ({data}: MessageEvent<{state: ModelState; samples: HandSample[]; rounds: number}>) => {
  try {
    let state=data.state;
    for (let i=0;i<data.rounds;i++) {
      state=epoch(state,data.samples);
      self.postMessage({state, done:i+1===data.rounds});
    }
  } catch {
    self.postMessage({error:'训练中断。已保留上一轮的参数，可以重试。'});
  }
};
