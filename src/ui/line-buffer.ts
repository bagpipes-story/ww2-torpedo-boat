// 2 行目の組み立て（ui/mission-line）が書き込む先（v0.13.20）: Phaser の Text と同じ口で、字を描かずに文と色だけを覚える。描くのは下の知らせの窓（ui/lamp）。
export class LineBuffer {
  text = '';
  color = '';
  readonly width = 0;
  scaleX = 1;
  setText(t: string): this {
    this.text = t;
    return this;
  }
  setColor(c: string): this {
    this.color = c;
    return this;
  }
  setScale(_k: number): this {
    return this;
  }
  destroy(): void {
    this.text = '';
  }
}
