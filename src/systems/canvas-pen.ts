// WebGL の無い端末（Canvas の描画）で HUD を描く受け口（v0.13.20）: systems/hud-pen が積む四角と帯を、2D の描き方で同じ所に描く。遊ぶ端末はみな WebGL なので、ここは「HUD が見えない」を無くすための控え:
// 速さより短さを取る（色を掛けた枠の写しを鍵ごとに 1 枚ずつ持つ・帯と輪の濃さは両端の平均・縁はぼかさない）。
import type Phaser from 'phaser';
import type { HudAtlas } from '../assets/hud-atlas-build';

/** systems/hud-pen が四角と帯を渡す先（WebGL は systems/quad-pen の QuadPen） */
export interface QuadSink {
  scale: number;
  use(tex: unknown): void;
  cut(): void;
  row(x0: number, y0: number, u0: number, v0: number, t0: number, x1: number, y1: number, u1: number, v1: number, t1: number): void;
  arc(cx: number, cy: number, ri: number, ro: number, r0: number, r1: number, n: number, u: number, v0: number, v1: number, rgb: number, a0: number, a1: number): void;
  sprite(x: number, y: number, w: number, h: number, cos: number, sin: number, u0: number, v0: number, u1: number, v1: number, tint: number): void;
}
interface Cam {
  readonly matrix: { readonly a: number; readonly b: number };
  readonly scrollX: number;
  readonly scrollY: number;
  addToRenderList(o: unknown): void;
}

/** 帯の絵の縁のぼけの分だけ細く・光の帯の濃さ */
const BAND_K = 0.86;
const SOFT_A = 0.3;
/** 色を掛けた写しの数の上限（超えたら作り直す） */
const CACHE_MAX = 1200;
const css = (rgb: number): string => `#${rgb.toString(16).padStart(6, '0')}`;

export class CanvasPen implements QuadSink {
  scale = 1;
  private c!: CanvasRenderingContext2D;
  private readonly softV: number;
  private readonly softU: number;
  private readonly tinted = new Map<number, HTMLCanvasElement>();
  /** 帯の両側の点（cut まで溜めて 1 つの形で塗る＝継ぎ目が出ない） */
  private readonly left: number[] = [];
  private readonly right: number[] = [];
  private rgb = 0;
  private alpha = 0;

  constructor(private readonly atlas: HudAtlas) {
    const s = atlas.frames.get('soft');
    this.softU = s ? (s.u0 + s.u1) / 2 : -1;
    this.softV = s ? s.v0 : -1;
  }

  begin(ctx: CanvasRenderingContext2D, cam: Cam): void {
    this.c = ctx;
    ctx.save();
    ctx.translate(-cam.scrollX, -cam.scrollY);
    this.scale = Math.hypot(cam.matrix.a, cam.matrix.b);
  }
  end(): void {
    this.cut();
    this.c.restore();
  }
  use(): void {
    this.cut();
  }

  row(x0: number, y0: number, u0: number, v0: number, t0: number, x1: number, y1: number, _u1: number, _v1: number, t1: number): void {
    const soft = this.isSoft(u0, v0);
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const k = soft ? 0.6 : BAND_K;
    this.left.push(mx + (x0 - mx) * k, my + (y0 - my) * k);
    this.right.push(mx + (x1 - mx) * k, my + (y1 - my) * k);
    this.rgb = t0 & 0xffffff;
    this.alpha += (((t0 >>> 24) + (t1 >>> 24)) / 510) * (soft ? SOFT_A : 1);
  }

  /** ぼけた光の帯の枠か */
  private isSoft(u: number, v: number): boolean {
    return Math.abs(u - this.softU) < 1e-6 && Math.abs(v - this.softV) < 1e-6;
  }

  arc(cx: number, cy: number, ri: number, ro: number, r0: number, r1: number, _n: number, u: number, v0: number, _v1: number, rgb: number, a0: number, a1: number): void {
    this.cut();
    const soft = this.isSoft(u, v0);
    const a = ((a0 + a1) / 2) * (soft ? SOFT_A : 1);
    if (a <= 0) return;
    const { c } = this;
    c.globalAlpha = Math.min(1, a);
    c.strokeStyle = css(rgb);
    c.lineWidth = (ro - ri) * (soft ? 0.6 : BAND_K);
    c.beginPath();
    c.arc(cx, cy, (ri + ro) / 2, Math.min(r0, r1) - Math.PI / 2, Math.max(r0, r1) - Math.PI / 2);
    c.stroke();
  }

  cut(): void {
    const { left, right, c } = this;
    const n = left.length;
    if (n >= 4 && this.alpha > 0) {
      c.globalAlpha = Math.min(1, this.alpha / (n / 2));
      c.fillStyle = css(this.rgb);
      c.beginPath();
      for (let i = 0; i < n; i += 2) if (i === 0) c.moveTo(left[0]!, left[1]!); else c.lineTo(left[i]!, left[i + 1]!);
      for (let i = n - 2; i >= 0; i -= 2) c.lineTo(right[i]!, right[i + 1]!);
      c.closePath();
      c.fill();
    }
    left.length = right.length = 0;
    this.alpha = 0;
  }

  sprite(x: number, y: number, w: number, h: number, cos: number, sin: number, u0: number, v0: number, u1: number, v1: number, tint: number): void {
    this.cut();
    const a = tint >>> 24;
    if (a === 0 || w === 0 || h === 0) return;
    const { c, atlas } = this;
    const rgb = tint & 0xffffff;
    const [W, H] = [atlas.canvas.width, atlas.canvas.height];
    const [sx, sy, sw, sh] = [u0 * W, v0 * H, (u1 - u0) * W, (v1 - v0) * H];
    c.save();
    c.globalAlpha = a / 255;
    c.transform(cos * Math.sign(w), sin * Math.sign(w), -sin * Math.sign(h), cos * Math.sign(h), x, y);
    const [aw, ah] = [Math.abs(w), Math.abs(h)];
    if (sw < 0.5 || sh < 0.5) {
      c.fillStyle = css(rgb);
      c.fillRect(-aw / 2, -ah / 2, aw, ah);
    } else if (rgb === 0xffffff) c.drawImage(atlas.canvas, sx, sy, sw, sh, -aw / 2, -ah / 2, aw, ah);
    else c.drawImage(this.copy(sx, sy, sw, sh, rgb), -aw / 2, -ah / 2, aw, ah);
    c.restore();
  }

  /** 枠に色を掛けた写し */
  private copy(sx: number, sy: number, sw: number, sh: number, rgb: number): HTMLCanvasElement {
    const key = (Math.round(sx) * 8192 + Math.round(sy)) * 0x1000000 + rgb;
    let t = this.tinted.get(key);
    if (t) return t;
    if (this.tinted.size >= CACHE_MAX) this.tinted.clear();
    t = document.createElement('canvas');
    t.width = Math.max(1, Math.round(sw));
    t.height = Math.max(1, Math.round(sh));
    const c = t.getContext('2d')!;
    const put = (): void => c.drawImage(this.atlas.canvas, sx, sy, sw, sh, 0, 0, t!.width, t!.height);
    put();
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = css(rgb);
    c.fillRect(0, 0, t.width, t.height);
    c.globalCompositeOperation = 'destination-in';
    put();
    this.tinted.set(key, t);
    return t;
  }
}

/** 空の Image（systems/quad-layer の addQuadLayer）の Canvas の描き方を、このペンに差し替えて見せる */
export function dressCanvas(img: Phaser.GameObjects.Image, pen: CanvasPen, draw: (pen: QuadSink) => void): void {
  (img as unknown as { renderCanvas: unknown }).renderCanvas = (r: { currentContext: CanvasRenderingContext2D }, src: unknown, cam: Cam) => {
    cam.addToRenderList(src);
    pen.begin(r.currentContext, cam);
    draw(pen);
    pen.end();
  };
  img.setVisible(true);
}
