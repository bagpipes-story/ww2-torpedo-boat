// 大きさと色の違う字を 1 行に並べて、1 枚の絵に描く Text（v0.13.20。上の 2 行＝ui/info-line・objective-line）。組み方は ui/line-runs（純粋）。
// Phaser の Text のまま（type・text・displayWidth・setAlpha も同じ＝画面の字を読む道具がそのまま使える）、描く所だけを替えた物。描き直して GPU へ上げるのは show で中身が替わった時だけ（§7）。
import Phaser from 'phaser';
import { RENDER_SCALE } from '../config/game-config';
import { TXT_RIM } from '../config/hud-ink-config';
import { HUD_FONT, hudTextStyle } from '../config/ui-config';
import { RICH_GAP, type Measure, type RichLayout } from './line-runs';

/** 縁取りの切れない余白と、段の上端から基線まで（段の高さの倍） */
const PAD = 4;
const BASE = 0.77;
const fontOf = (px: number, bold: boolean): string => `${bold ? 'bold ' : ''}${px}px ${HUD_FONT}`;

export class RichText extends Phaser.GameObjects.Text {
  private lay: RichLayout | null = null;
  private readonly rowPx: number;
  private readonly rim: number;

  constructor(scene: Phaser.Scene, px: number, rowPx: number, rim: number) {
    super(scene, 0, 0, '', hudTextStyle(px));
    this.rowPx = rowPx;
    this.rim = rim;
    this.setOrigin(0.5, 0);
    scene.add.existing(this);
  }

  /** 字の幅（論理 px） */
  readonly measure: Measure = (text, px, bold) => {
    this.context.font = fontOf(px, bold);
    return this.context.measureText(text).width;
  };

  /** 中身を替える: text は出している文（道具が読む）・color は行の色（同） */
  show(text: string, lay: RichLayout, color: string): void {
    this.lay = lay;
    this.style.color = color;
    this.style.fontSize = `${Math.round(lay.px * 10) / 10}px`;
    if (this.text !== text) this.setText(text);
    else this.updateText();
  }
  /** 真ん中 x・字の段の上端 top に置く（余白の分だけ上へ） */
  place(x: number, top: number): this {
    return this.setPosition(Math.round(x), top - PAD);
  }
  /** 字の左右の端（余白を除く） */
  get inkLeft(): number { return this.x - this.width / 2 + PAD; }
  get inkRight(): number { return this.x + this.width / 2 - PAD; }
  /** 段の下端 */
  get bottom(): number { return this.y + this.height - PAD; }
  /** 段の数 */
  get rows(): number { return this.lay ? this.lay.rows.length : 1; }

  /** 作る時の空の字は描かない。中身は段ごとに、先に縁を全部、次に字を全部（隣の縁が字に掛からない） */
  override updateText(): this {
    const { lay } = this;
    if (!lay) return this;
    const { canvas, context: c } = this;
    const S = RENDER_SCALE;
    const w = Math.ceil((lay.w + PAD * 2) * S);
    const h = Math.ceil((lay.rows.length * this.rowPx + PAD * 2) * S);
    this.width = w / S;
    this.height = h / S;
    this.updateDisplayOrigin();
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      this.frame.setSize(w, h);
    } else c.clearRect(0, 0, w, h);
    c.save();
    c.scale(S, S);
    c.translate(PAD, PAD);
    c.textBaseline = 'alphabetic';
    c.lineJoin = 'round';
    c.lineWidth = this.rim;
    for (const edge of [true, false]) {
      lay.rows.forEach((row, n) => {
        const x0 = (lay.w - row.w) / 2;
        const y = n * this.rowPx + this.rowPx * BASE;
        for (const q of row.runs) {
          c.font = fontOf(q.px, q.run.bold);
          if (edge) {
            c.strokeStyle = TXT_RIM;
            c.strokeText(q.run.text, x0 + q.x, y);
            continue;
          }
          c.globalAlpha = q.run.a;
          c.fillStyle = q.run.color;
          c.fillText(q.run.text, x0 + q.x, y);
          if (!q.run.rule || q.gap === 0) continue;
          c.globalAlpha = 0.42;
          c.fillRect(x0 + q.x - q.gap / 2 - 0.5, n * this.rowPx + (this.rowPx - RICH_GAP.ruleH) / 2 + 1, 1, RICH_GAP.ruleH);
        }
      });
      c.globalAlpha = 1;
    }
    c.restore();
    const r = this.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    if (r && r.gl) this.frame.source.glTexture = r.canvasToTexture(canvas, this.frame.source.glTexture ?? undefined, true);
    return this;
  }
}
