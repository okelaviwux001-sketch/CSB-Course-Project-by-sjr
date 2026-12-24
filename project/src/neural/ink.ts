export type InkPoint = { x:number; y:number };
export type Stroke = InkPoint[];

// Center the entire glyph, not individual strokes. Work at 8x resolution,
// then average the covered area of each of the 64 cells.
export function raster(strokes: Stroke[]): number[] | null {
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for (const stroke of strokes) for (const p of stroke) {
    x0=Math.min(x0,p.x); y0=Math.min(y0,p.y);
    x1=Math.max(x1,p.x); y1=Math.max(y1,p.y);
  }
  const w=x1-x0, h=y1-y0;
  if (!Number.isFinite(w+h) || Math.max(w,h)<10) return null;
  const scale=Math.min(43/Math.max(w,1),55/Math.max(h,1));
  const mask=new Uint8Array(64*64);
  function dab(x:number,y:number) {
    for (let a=Math.max(0,Math.floor(x-5)); a<=Math.min(63,Math.ceil(x+5)); a++) {
      for (let b=Math.max(0,Math.floor(y-5)); b<=Math.min(63,Math.ceil(y+5)); b++) {
        if ((a+.5-x)**2+(b+.5-y)**2<=21) mask[b*64+a]=1;
      }
    }
  }
  for (const stroke of strokes) {
    let prev:InkPoint|undefined;
    for (const point of stroke) {
      const x=(point.x-(x0+x1)/2)*scale+32, y=(point.y-(y0+y1)/2)*scale+32;
      if (prev) {
        const count=Math.max(1,Math.ceil(Math.hypot(x-prev.x,y-prev.y)));
        for(let j=1;j<=count;j++) dab(prev.x+(x-prev.x)*j/count,prev.y+(y-prev.y)*j/count);
      } else dab(x,y);
      prev={x,y};
    }
  }
  const result=Array<number>(64).fill(0);
  for(let i=0;i<mask.length;i++) if(mask[i]) result[Math.floor(i/512)*8+Math.floor((i%64)/8)]+=1/64;
  return result;
}
