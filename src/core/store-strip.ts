// ストアの「艇の装備」の札の帯の規則（v0.13.7）: 品が 9 でも 30 でも同じ形（入るなら全部・入らなければ丸ごとの札だけを並べて横に払う）。並びの順・札の幅・払いと押しの見分け・
// 止まる所・選んだ札を見せる最小の動き。Phaser にも DOM にも依らない（tests/store-strip）。払っている間は確保なし（StripDrag の欄を書くだけ）。
// ユーザーの要望（2026-12-23）「ストアの装備は今後増える可能性があります。」。値は設計の既定。

export const STRIP_GAP = 10;
/** 札の幅の下限と上限・払う帯の札の始まり（左右の端のボタンの内） */
export const STRIP_MIN_W = 150;
export const STRIP_MAX_W = 200;
export const STRIP_X0 = 74;
const MARGIN = 24;
/** 札の 1 枚の送りの下限（丸ごとの札の数を決める） */
const MIN_PITCH = 160;
/** 押しと払いの境 px（親指の転がりは押し）・札が光るまでの ms・払いの勢いを伸ばす ms・止まるまでの ms・端の外の重さ */
export const STRIP_TAP_PX = 18;
export const STRIP_LIGHT_MS = 60;
export const STRIP_FLICK_MS = 180;
export const STRIP_SETTLE_MS = 240;
export const STRIP_EDGE_K = 0.35;
/** 触って効く高さ（指がこの外へ出たら、その押しはやめたとみなす） */
export const STRIP_Y0 = 572;
export const STRIP_Y1 = 716;

export interface StripGeo {
  readonly n: number;
  /** 札が全部は入らず、横に払う */
  readonly scroll: boolean;
  /** 丸ごと見える札の数 */
  readonly k: number;
  readonly w: number;
  readonly pitch: number;
  readonly x0: number;
  /** 左端に来る札の番号の一番大きい物 */
  readonly maxFirst: number;
}

/** 画面の幅 W に n 枚: 全部を並べた幅が 150 以上なら払わない（200 まで）。足りなければ左右に端のボタンを置き、間に丸ごとの札だけ */
export function stripGeo(W: number, n: number): StripGeo {
  const all = n > 0 ? Math.floor((W - 2 * MARGIN - STRIP_GAP * (n - 1)) / n) : STRIP_MAX_W;
  if (all >= STRIP_MIN_W) {
    const w = Math.min(all, STRIP_MAX_W);
    return { n, scroll: false, k: n, w, pitch: w + STRIP_GAP, x0: MARGIN, maxFirst: 0 };
  }
  const room = W - 2 * STRIP_X0 + STRIP_GAP;
  const k = Math.floor(room / MIN_PITCH);
  const pitch = Math.floor(room / k);
  return { n, scroll: true, k, w: pitch - STRIP_GAP, pitch, x0: STRIP_X0, maxFirst: Math.max(0, n - k) };
}

/** 札の並び（表の番号の並び）: 種類の順 → 表の順・ご褒美はその種類の最後 */
export function stripOrder(cats: readonly number[], reward: readonly boolean[]): number[] {
  return cats.map((_, i) => i).sort((a, b) => cats[a]! - cats[b]! || Number(reward[a]) - Number(reward[b]) || a - b);
}

export function stripClamp(g: StripGeo, first: number): number {
  return Math.max(0, Math.min(g.maxFirst, Math.round(first)));
}
/** 札 i が丸ごと見える最小の動きの後の左端の番号。first は今の左端か、種類のボタンと開いた時は種類の頭の札（＝頭を左端へ。札 i が見えない時だけその先まで） */
export function stripReveal(g: StripGeo, first: number, i: number): number {
  const f = stripClamp(g, first);
  return stripClamp(g, i < f ? i : i >= f + g.k ? i - g.k + 1 : f);
}
/** 端のボタンの 1 回（1 枚を残して 1 ページ） */
export function stripPage(g: StripGeo, first: number, dir: -1 | 1): number {
  return stripClamp(g, stripClamp(g, first) + dir * Math.max(1, g.k - 1));
}
/** 札 i の左端の x（scroll は払った px） */
export function stripCardX(g: StripGeo, i: number, scroll: number): number {
  return g.x0 + i * g.pitch - scroll;
}
/** 端のボタンに出す隠れた札の数と、選んだ札がその側に隠れているか */
export function stripHidden(g: StripGeo, first: number, sel: number): { left: number; right: number; selLeft: boolean; selRight: boolean } {
  const f = stripClamp(g, first);
  return { left: f, right: Math.max(0, g.n - g.k - f), selLeft: sel >= 0 && sel < f, selRight: sel >= f + g.k };
}

/** 払いの勢いの物差し: 直前 WINDOW ms の動きから（止めてから離せば 0） */
const WINDOW_MS = 90;
const SAMPLES = 8;

/**
 * 指 1 本の押しと払い。座標は論理 px・時刻は ms。down → move… → up か cancel。払える帯は横に 18 px 動けば払い＝もう選べない。払えない帯（札が全部見えている）は払いにならず、同じ札の内で離せば押し。
 * 縦は帯の外へ出た時だけやめた事になる（戻っても選ばない。帯は動かさない）。取り消された指も選ばない。
 * 勢いで滑っている間（gliding）に触れれば止めるだけ（離しても選ばない）。座標の無い down（道具と試験）はその札を押したとみなす
 */
export class StripDrag {
  /** 払った px（端の外は 0.35 倍の重さ）。払っていない間は down の時の値 */
  scroll = 0;
  dragging = false;
  private g: StripGeo;
  private id = -1;
  private card = -1;
  private x0 = 0;
  private scroll0 = 0;
  private stopped = false;
  /** 帯の上か下へ出た（もう選べない） */
  private off = false;
  /** 払えない帯で、今は押した札の外にいる（戻れば押し） */
  private out = false;
  private readonly xs = new Float64Array(SAMPLES);
  private readonly ts = new Float64Array(SAMPLES);
  private count = 0;

  constructor(g: StripGeo) {
    this.g = g;
  }

  get active(): boolean {
    return this.id !== -1;
  }
  /** 札から外れた（払ったか、帯か札の外にいる）＝光を消す */
  get left(): boolean {
    return this.dragging || this.off || this.out;
  }
  /** 帯を動かしたか、滑っている帯を止めた＝離した後は settle() の番号へ（ほかは前の番号のまま） */
  get moved(): boolean {
    return this.dragging || this.stopped;
  }

  /** 指が触れた。scroll は今の px、gliding は滑っている途中。光らせる札を返す（光らせない時は −1） */
  down(id: number, x: number, t: number, card: number, scroll: number, gliding = false): number {
    if (this.id !== -1) return -1;
    this.id = id;
    this.card = card;
    this.x0 = x;
    this.scroll = this.scroll0 = scroll;
    this.dragging = this.off = this.out = false;
    this.stopped = gliding;
    this.count = 0;
    this.sample(x, t);
    return gliding ? -1 : card;
  }

  /** 指が動いた。払いになっていれば true（scroll を書いた） */
  move(id: number, x: number, t: number, y = NaN): boolean {
    if (id !== this.id) return false;
    if (y < STRIP_Y0 || y > STRIP_Y1) this.off = true;
    if (!Number.isFinite(x) || !Number.isFinite(this.x0)) return false;
    const d = x - this.x0;
    if (!this.g.scroll) {
      const c = stripCardX(this.g, this.card, 0);
      this.out = Math.abs(d) >= STRIP_TAP_PX && (x < c || x > c + this.g.w); // 札の縁を押した指の転がりは押しのまま
      return false;
    }
    this.sample(x, t);
    if (!this.dragging && Math.abs(d) < STRIP_TAP_PX) return false;
    this.dragging = true;
    const max = this.g.maxFirst * this.g.pitch;
    const s = this.scroll0 - d;
    this.scroll = s < 0 ? s * STRIP_EDGE_K : s > max ? max + (s - max) * STRIP_EDGE_K : s;
    return true;
  }

  /** 指が離れた: 選ぶ札（押しだった時だけ。ほかは −1）。払いか止めだった時は settle() の番号へ滑らせる */
  up(id: number, x: number, t: number, canceled = false, y = NaN): number {
    if (id !== this.id) return -1;
    if (!canceled) this.move(id, x, t, y);
    const tap = !canceled && !this.left && !this.stopped;
    if (canceled) this.count = 0; // 勢いなしで近い札へ
    this.id = -1;
    return tap ? this.card : -1;
  }

  cancel(): void {
    if (this.id !== -1) this.up(this.id, NaN, 0, true);
  }

  /** 止まる札（左端の番号）: 今の px ＋ 勢い × 180 ms を札の境へ */
  settle(): number {
    return stripClamp(this.g, (this.scroll - this.velocity() * STRIP_FLICK_MS) / this.g.pitch);
  }

  /** 指の速さ px/ms（右が正）。直前 90 ms の内だけを見る */
  velocity(): number {
    if (!this.dragging || this.count < 2) return 0;
    const last = (this.count - 1) % SAMPLES;
    const t1 = this.ts[last]!;
    let from = last;
    for (let k = 1; k < Math.min(SAMPLES, this.count); k++) {
      const i = (this.count - 1 - k) % SAMPLES;
      if (t1 - this.ts[i]! > WINDOW_MS) break;
      from = i;
    }
    const dt = t1 - this.ts[from]!;
    return dt > 0 ? (this.xs[last]! - this.xs[from]!) / dt : 0;
  }

  private sample(x: number, t: number): void {
    if (!Number.isFinite(x)) return;
    const i = this.count % SAMPLES;
    this.xs[i] = x;
    this.ts[i] = t;
    this.count++;
  }
}
