// 2 行目の組み立て（ui/mission-line）が書き込む先（v0.13.20）: Phaser の Text と同じ口で、字を描かずに文と色だけを覚える。分けて描くのは ui/mission-desk → ui/line-desk → 自艇のそばの板（ui/order-plate）と上中央の 1 行（ui/info-line）。
export class LineBuffer {
  text = '';
  color = '';
  setText(t: string): this {
    this.text = t;
    return this;
  }
  setColor(c: string): this {
    this.color = c;
    return this;
  }
}
