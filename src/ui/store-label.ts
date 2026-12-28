// ストアの画面の字 1 つ（v0.13.7）: 端末の字の高さに依らず基線で置き、後から字・色・幅の限り（縮める）を替えられる。字を描くのは作る時と字か色が替わった時だけ（§7）。
// 字はどれもシーンの表に直に置く（Container に入れない＝ヘッドレスの道具が画面の字をシーンの表から読む）。
// Phaser の Text は初めて空でない字を入れた時に 1 つだけ作る: 作ると同時に空の字を描いて GPU へ上げ、余白を足してもう 1 回…と 3 回上げる物を、1 回で済ませる（StoreText）。
// 使わない字（ほかの段の本文・空の升）は物を作らない。1 画面に 80〜90 の字があり、交換の度に作り直すので効く（測った値は CHANGELOG）。
import Phaser from 'phaser';
import { DEPTH, RENDER_SCALE } from '../config/game-config';
import { STAGE_AMBER, STAGE_COL, STAGE_INFO } from '../config/store-stage-config';
import { hudTextStyle } from '../config/ui-config';

/** 影のにじみが切れない余白 */
const PAD = { left: 6, right: 6, top: 4, bottom: 8 } as const;
/** y の指す所から基線まで（字の大きさの倍）: 字の上端・真ん中・下端（設計の見本の Canvas の字の置き方と同じ高さ） */
const BASE = { top: 0.85, mid: 0.27, bottom: -0.31 } as const;
const snap = (v: number): number => Math.round(v * RENDER_SCALE) / RENDER_SCALE;

export interface StoreLabelOpts {
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  /** y が指す所（既定は字の上端） */
  v?: keyof typeof BASE;
  /** 影なし（濃い地・琥珀の地の上） */
  flat?: boolean;
  /** 影のにじみ px（既定 5） */
  blur?: number;
  depth?: number;
  name?: string;
  /** 2 行以上（'\n'）の行の送り px */
  lineH?: number;
}

/** 字の寸法（基線の高さなど）は太さと大きさごとに 1 回だけ測る: Phaser は Text を作る度に測り直す（80〜90 の字のある画面を開く瞬間に効く） */
const METRICS = new Map<number, Phaser.Types.GameObjects.Text.TextMetrics>();

/** 初めて開く画面で、開いた瞬間に描く字の数と、その後の 1 コマに描く字の数 */
const FIRST_DRAWS = 6;
const FRAME_DRAWS = 12;
/** このコマにまだ描ける字の数（ふだんは限りなし）と、寸法だけ決めて字の絵を後のコマに回した物 */
let room = Infinity;
let late: StoreText[] = [];
const OPENED = new Set<string>();

/**
 * 画面を初めて開く時だけ、字の絵を何コマかに分けて描く（60〜80 の字を 1 コマで描いて GPU へ上げると、開いた瞬間に止まる）。寸法はその場で決めるので並びは同じ。
 * 2 回目から（交換の後の作り直し・タブ・戻った時）は今までどおり同じコマに全部描く＝ちらつかない。name は画面とタブの名
 */
export function spreadLabels(scene: Phaser.Scene, name: string): void {
  if (OPENED.has(name)) return;
  OPENED.add(name);
  room = FIRST_DRAWS;
  late = [];
  let opening = true; // 作ったコマの preupdate は数えない
  const stop = (): void => {
    scene.events.off('preupdate', step);
    scene.events.off('shutdown', stop);
    room = Infinity;
    late = [];
  };
  const step = (): void => {
    if (opening) { opening = false; return; }
    room = FRAME_DRAWS;
    while (late.length > 0 && room > 0) late.shift()!.draw();
    if (late.length === 0) stop();
  };
  scene.events.on('preupdate', step);
  scene.events.once('shutdown', stop);
}

/** 空の間は描かない Text（作る時に空の字を描かず、余白・揃え・行の送りを決めてから 1 回だけ描く） */
class StoreText extends Phaser.GameObjects.Text {
  /** 字の絵を後のコマへ回した（寸法はもう決まっている） */
  private due = false;

  override updateText(): this {
    if (this.text === '') return this;
    if (this.due || room <= 0) {
      this.measure();
      if (!this.due) late.push(this);
      this.due = true;
      return this;
    }
    room--;
    super.updateText();
    return this;
  }
  override willRender(camera: Phaser.Cameras.Scene2D.Camera): boolean {
    return !this.due && super.willRender(camera);
  }
  draw(): void {
    if (!this.due || !this.scene) return; // 描く前に消えた
    this.due = false;
    this.updateText();
  }
  /** Phaser の updateText の寸法の所だけ（幅の決めと折り返しはここでは使わない） */
  private measure(): void {
    this.style.syncFont(this.canvas, this.context);
    const size = Phaser.GameObjects.GetTextSize(this, this.style.getTextMetrics(), this.text.split('\n')) as { width: number; height: number };
    this.width = size.width + PAD.left + PAD.right;
    this.height = size.height + PAD.top + PAD.bottom;
    this.updateDisplayOrigin();
  }
}

export class StoreLabel {
  /** 描いた幅（縮めた後。空なら 0） */
  width = 0;
  private t: StoreText | null = null;
  private s = '';
  private k = 1;
  private a = 1;
  private on = true;
  private dead = false;
  private name: string;
  private readonly align: 'left' | 'center' | 'right';
  private readonly dy: number;
  /** 基線の、字の絵の上端から */
  private ay = 0;
  private y: number;

  constructor(private readonly scene: Phaser.Scene, private x: number, y: number, private readonly px: number, private c: string, private readonly o: StoreLabelOpts = {}) {
    this.align = o.align ?? 'left';
    this.name = o.name ?? '';
    this.dy = px * BASE[o.v ?? 'top'];
    this.y = y + this.dy;
  }

  /** 字を替える（c を渡せば色も一緒に＝描き直しは 1 回）。maxW より広ければ minK まで縮める（描いた幅を返す） */
  set(text: string, maxW = Infinity, minK = 0, c = this.c): number {
    const t = this.t;
    this.s = text;
    if (t && text !== '') {
      const ink = t.style.color !== c;
      if (ink) t.style.color = c; // 描き直しは下で 1 回だけ
      if (t.text !== text) t.setText(text);
      else if (ink) t.updateText();
    }
    this.c = c;
    if (!t && text !== '' && !this.dead) this.make();
    this.t?.setVisible(this.on && text !== '');
    const w = this.natural;
    return this.scale(text === '' || w <= maxW ? 1 : Math.max(minK, maxW / w));
  }
  /** 今の字の縮める前の幅 */
  get natural(): number {
    return this.s === '' || !this.t ? 0 : this.t.width - PAD.left - PAD.right;
  }
  /** 倍率だけを替える（並べて一緒に縮める時） */
  scale(k: number): number {
    this.k = k;
    this.width = this.natural * k;
    this.place();
    return this.width;
  }
  /** 置き場を替える（y は作る時と同じ所＝v を指す。省けば x だけ） */
  move(x: number, y?: number): this {
    this.x = x;
    if (y !== undefined) this.y = y + this.dy;
    this.place();
    return this;
  }
  color(c: string): this {
    if (c === this.c) return this;
    this.c = c;
    this.t?.setColor(c);
    return this;
  }
  show(v: boolean): this {
    this.on = v;
    this.t?.setVisible(v && this.s !== '');
    return this;
  }
  alpha(a: number): this {
    this.a = a;
    this.t?.setAlpha(a);
    return this;
  }
  /** 物の名（道具が読む） */
  setName(n: string): this {
    this.name = n;
    this.t?.setName(n);
    return this;
  }
  destroy(): void {
    this.dead = true;
    this.t?.destroy();
    this.t = null;
  }

  /** 初めての字: 余白・揃え・行の送りを決めてから 1 回だけ描く */
  private make(): void {
    const { px, o } = this;
    const kind = px * 2 + (o.bold ? 1 : 0);
    const known = METRICS.get(kind);
    const t = new StoreText(this.scene, this.x, this.y, '', {
      ...hudTextStyle(px, this.c),
      ...(known ? { metrics: known } : {}),
      ...(o.bold ? { fontStyle: 'bold' } : {}),
      ...(o.flat ? {} : { shadow: { offsetX: 0, offsetY: RENDER_SCALE, blur: (o.blur ?? 5) * RENDER_SCALE, color: 'rgba(0,0,0,0.85)', stroke: false, fill: true } }),
    });
    Object.assign(t.padding, PAD);
    const m = t.style.getTextMetrics();
    if (!known) METRICS.set(kind, m);
    if (o.lineH !== undefined) t.lineSpacing = o.lineH - m.fontSize;
    t.style.align = this.align;
    this.ay = PAD.top + Math.round(m.ascent);
    t.setText(this.s).setDepth(o.depth ?? DEPTH.hud + 1).setAlpha(this.a);
    if (this.name) t.setName(this.name);
    this.t = this.scene.add.existing(t);
  }

  /** 基線と揃えの x が動かない置き方（左上を画素に合わせる） */
  private place(): void {
    const t = this.t;
    if (!t || this.s === '') return;
    const inner = t.width - PAD.left - PAD.right;
    const ax = PAD.left + (this.align === 'center' ? inner / 2 : this.align === 'right' ? inner : 0);
    const k = this.k;
    if (t.scaleX !== k) t.setScale(k);
    t.setOrigin(ax / Math.max(1, t.width), this.ay / Math.max(1, t.height)).setPosition(snap(this.x - ax * k) + ax * k, snap(this.y - this.ay * k) + this.ay * k);
  }
}

/** 琥珀の小さい札「次」（次に交換する一番安い品）。右端か左端の x と上端の y で置く */
export class StoreNextTag {
  readonly width: number;
  private readonly box: Phaser.GameObjects.Graphics;
  private readonly label: StoreLabel;

  constructor(scene: Phaser.Scene, text: string, depth: number = DEPTH.hud + 1) {
    this.label = new StoreLabel(scene, 0, 0, STAGE_INFO.nextPx, STAGE_COL.ink, { bold: true, flat: true, align: 'center', v: 'mid', depth: depth + 0.1 });
    this.width = this.label.set(text) + 14;
    this.box = scene.add.graphics().setDepth(depth);
    this.box.fillStyle(STAGE_AMBER, 1).fillRect(0, 0, this.width, STAGE_INFO.nextH);
  }
  place(left: number, y: number): this {
    this.box.setPosition(left, y);
    this.label.move(left + this.width / 2, y + 12);
    return this;
  }
  show(v: boolean): this {
    this.box.setVisible(v);
    this.label.show(v);
    return this;
  }
  alpha(a: number): this {
    this.box.setAlpha(a);
    this.label.alpha(a);
    return this;
  }
  destroy(): void {
    this.box.destroy();
    this.label.destroy();
  }
}
