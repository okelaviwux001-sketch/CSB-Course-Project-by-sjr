import { expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extensionReferenceCircuit } from './extension-fixtures';
import { referenceCircuit } from './fixtures';
import { judge } from '../src/simulator';
import { testInputs, testSequences, mainLevels } from '../src/levels';
import { analyzeLessonStructure } from '../src/efficiency';
import { createWorkspace, parseWorkspace, serializeWorkspace } from '../src/storage';
import { defaultSolutions, updateSolution } from '../src/solutions';
import { architectureLibrary } from '../src/architectureCircuits';
it('grades both parity trees with equal resources and different path depth',()=>{
 const results=[false,true].map(balanced=>{const c=extensionReferenceCircuit(1001,balanced);expect(judge(c).passed).toBe(true);return analyzeLessonStructure(c,{});});
 expect(testInputs(1001)).toHaveLength(16);
 for(const r of results){expect(r.status).toBe('analyzed');if(r.status==='analyzed')expect(r.resources.gateInstances).toBe(3);}
 expect(results.map(r=>r.status==='analyzed'?[r.logicDepth,r.estimatedDelay]:null)).toEqual([[3,6],[2,4]]);
 const wrong=extensionReferenceCircuit(1001);wrong.nodes.find(n=>n.type==='XOR')!.type='OR';expect(judge(wrong).passed).toBe(false);
});
it('exhaustively verifies unsigned comparison and rejects swapped outputs',()=>{
 const c=extensionReferenceCircuit(1003), result=judge(c);expect(result.passed).toBe(true);expect(result.rows).toHaveLength(256);
 for(const r of result.rows)expect(Object.values(r.actualOutputs).reduce<number>((s,v)=>s+Number(v),0)).toBe(1);
 for(const w of c.wires){if(w.target==='GT')w.target='LT';else if(w.target==='LT')w.target='GT';}expect(judge(c).passed).toBe(false);
});
it('covers every reachable counter transition, reset priority, pauses and repeated wraps',()=>{
 const c=extensionReferenceCircuit(1002);expect(judge(c).passed).toBe(true);
 const sequences=testSequences(1002);expect(sequences[0].steps.filter(s=>s.tick&&s.expectedOutputs.Q===0)).toHaveLength(3);
 const covered=new Set<string>();
 for(const seq of sequences){let old=0;for(const step of seq.steps){covered.add(`${old}:${step.inputs.E}:${step.inputs.R}:${step.tick}`);if(step.tick)old=step.inputs.R?0:step.inputs.E?(old+1)%10:old;expect(step.expectedOutputs.Q).toBe(old);}}
 for(let q=0;q<10;q++)for(const e of [0,1])for(const r of [0,1])for(const tick of [false,true])expect(covered.has(`${q}:${e}:${r}:${tick}`)).toBe(true);
 const wrong=structuredClone(c);wrong.wires.find(w=>w.targetHandle==='rst')!.source='E';expect(judge(wrong).passed).toBe(false);
 const binary=structuredClone(c);binary.nodes.push({id:'zero',type:'CONST',label:'CONST',bits:1,value:0,position:{x:100,y:100}});
 const masks=binary.nodes.filter(n=>n.type==='NOT'&&binary.wires.some(w=>w.target===n.id&&binary.nodes.find(s=>s.id===w.source)?.type==='AND'));
 expect(masks).toHaveLength(4);for(const n of masks)binary.wires.find(w=>w.target===n.id)!.source='zero';
 expect(judge(binary).passed).toBe(false);
 const always=structuredClone(c),one=always.nodes.find(n=>n.type==='CONST')!;for(const w of always.wires)if(w.source==='E')w.source=one.id;expect(judge(always).passed).toBe(false);
 const bad=structuredClone(c);bad.wires.find(w=>w.target==='Q')!.sourceHandle='out';expect(judge(bad).passed).toBe(false);
});
it('exports a recoverable demo with all three proofs and two parity designs',()=>{
 let w=createWorkspace();w.library=architectureLibrary();
 for(const level of mainLevels.filter(l=>l.id<=26)){w.circuits[level.id]=referenceCircuit(level.id);w.proofs[level.id]=structuredClone(w.circuits[level.id]);}
 for(const id of [1001,1002,1003]){w.circuits[id]=extensionReferenceCircuit(id,false);w.extensionProofs[id]=structuredClone(w.circuits[id]);}
 w.solutions=defaultSolutions(w.circuits,w.library);w=updateSolution(w,1001,{type:'rename',name:'串联XOR'});
 w.circuits[1001]=extensionReferenceCircuit(1001,true);w=updateSolution(w,1001,{type:'copy',name:'平衡XOR'});w.currentLevel=1001;
 const text=serializeWorkspace(w,2);expect(parseWorkspace(text)).toEqual(w);
 mkdirSync('work/coursework-part7',{recursive:true});writeFileSync('work/coursework-part7/BFC演示-v7.json',text);
},120000);
