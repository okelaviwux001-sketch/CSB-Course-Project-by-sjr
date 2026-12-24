import type { Circuit, GateType } from '../src/contracts';
import { getLevel } from '../src/levels';
type Pin = { node: string; port: string };

class Builder {
  circuit: Circuit;
  private next = 0;
  constructor(id: number) {
    const level = getLevel(id);
    this.circuit = {
      levelId: id, revision: 0, wires: [],
      nodes: [
        ...level.inputPorts.map((p, index) => ({ id: p.id, label: p.label, bits: p.bits, type: 'INPUT' as const, position: { x: 80, y: 70 + index * 145 } })),
        ...level.outputPorts.map((p, index) => ({ id: p.id, label: p.label, bits: p.bits, type: 'OUTPUT' as const, position: { x: 1030, y: 150 + index * 145 } })),
      ],
    };
  }
  input(node: string): Pin { return { node, port: 'out' }; }
  wire(source: Pin, node: string, port: string) {
    this.circuit.wires.push({ id: `w${this.circuit.wires.length + 1}`, source: source.node, sourceHandle: source.port, target: node, targetHandle: port });
  }
  output(source: Pin, node = 'Y') { this.wire(source, node, 'in'); }
  node(type: GateType, bits = 1, value?: number): string {
    const id = `g${++this.next}`;
    this.circuit.nodes.push({ id, type, label: type, bits, ...(value === undefined ? {} : { value }), position: { x: 260 + ((this.next - 1) % 4) * 175, y: 60 + Math.floor((this.next - 1) / 4) * 140 } });
    return id;
  }
  gate(type: GateType, a: Pin, b?: Pin): Pin {
    const id = this.node(type);
    this.wire(a, id, 'a');
    if (b) this.wire(b, id, 'b');
    return this.input(id);
  }
  constant(value: number, bits = 1): Pin { return this.input(this.node('CONST', bits, value)); }
  split(source: Pin, bits: number): Pin[] {
    const id = this.node('SPLIT', bits);
    this.wire(source, id, 'in');
    return Array.from({ length: bits }, (_, bit) => ({ node: id, port: `out${bit}` }));
  }
  join(bits: Pin[]): Pin {
    const id = this.node('JOIN', bits.length);
    bits.forEach((source, bit) => this.wire(source, id, `in${bit}`));
    return this.input(id);
  }
  mux(a: Pin, b: Pin, s: Pin): Pin {
    const noS = this.gate('NOT', s);
    return this.gate('OR', this.gate('AND', a, noS), this.gate('AND', b, s));
  }
  fullAdder(a: Pin, b: Pin, cin: Pin): { sum: Pin; cout: Pin } {
    const x = this.gate('XOR', a, b);
    return { sum: this.gate('XOR', x, cin), cout: this.gate('OR', this.gate('AND', a, b), this.gate('AND', x, cin)) };
  }
  ripple(a: Pin[], b: Pin[], cin: Pin): { sum: Pin; cout: Pin } {
    const bits: Pin[] = [];
    let carry = cin;
    a.forEach((value, index) => {
      const adder = this.fullAdder(value, b[index], carry);
      bits.push(adder.sum);
      carry = adder.cout;
    });
    return { sum: this.join(bits), cout: carry };
  }
}


export function extensionReferenceCircuit(id: number, balanced = true): Circuit {
  const b = new Builder(id);
  if (id === 1001) {
    const a = b.split(b.input('A'), 4);
    const pair = b.gate('XOR', a[0], a[1]);
    b.output(balanced ? b.gate('XOR', pair, b.gate('XOR', a[2], a[3])) : b.gate('XOR', b.gate('XOR', pair, a[2]), a[3]), 'P');
  } else if (id === 1003) {
    const a = b.split(b.input('A'),4), c = b.split(b.input('B'),4);
    let equal = b.gate('XNOR', a[3], c[3]), greater = b.gate('AND', a[3], b.gate('NOT', c[3]));
    for (let bit=2;bit>=0;bit--) {
      greater = b.gate('OR', greater, b.gate('AND', equal, b.gate('AND', a[bit], b.gate('NOT',c[bit]))));
      equal = b.gate('AND', equal, b.gate('XNOR',a[bit],c[bit]));
    }
    b.output(greater,'GT'); b.output(equal,'EQ'); b.output(b.gate('NOT',b.gate('OR',greater,equal)),'LT');
  } else if (id === 1002) {
    const reg=b.node('DFF',4), q=b.split({node:reg,port:'q'},4);
    const nine=b.gate('AND',b.gate('AND',q[3],q[0]),b.gate('AND',b.gate('NOT',q[2]),b.gate('NOT',q[1])));
    const next: Pin[]=[]; let carry=b.constant(1);
    for(let bit=0;bit<4;bit++) {
      const increment=b.gate('XOR',q[bit],carry); carry=b.gate('AND',q[bit],carry);
      next.push(b.mux(q[bit],b.gate('AND',increment,b.gate('NOT',nine)),b.input('E')));
    }
    b.wire(b.join(next),reg,'d'); b.wire(b.input('R'),reg,'rst'); b.output({node:reg,port:'q'},'Q');
  } else throw new Error('Unknown extension');
  if (id !== 1001) {
    let index = 0;
    for (const node of b.circuit.nodes) {
      if (node.type === 'OUTPUT') node.position.x = 1800;
      else if (node.type !== 'INPUT') { node.position = { x: 270 + (index % 8) * 175, y: 70 + Math.floor(index / 8) * 140 }; index++; }
    }
  }
  return b.circuit;
}
