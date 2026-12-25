// Title・Briefing・Result の矩形ボタンとビルド番号（v0.4.0）。静的な画面なので作るのは 1 回だけ。見た目が変わるのは押下・有効・選択・2 行目のときだけ（§7）。
// 押下はボタンの上で、同じ指をボタンの上で離すと決定（外で離す・iOS がタッチを取り消せば取り消し）。画面ができてから delayMs は押下を受けない（前の画面から押しっぱなしの指・2 度押しで進まない）。
// v0.11.0 S1: 英語の時だけ、題・2 行目・右の文が中に収まらなければ作る時と文を替えた時に縮める（EN_FIT_MIN_SCALE まで。日本語は縮めない＝今の物のまま）。
// 余白（padX）と物の名（name。Title の言語のボタン）を選べる（省けば今のまま）。
// v0.13.7: 題も 2 行目も無い枠（bare。ストアの札・ドック・タブ）は字の物を作らない＝字は呼ぶ側が別に置く。
// v0.13.5: 後から見た目の組を替えられる（setSkin）・center 揃えの 2 行目は '\n' で 2 行以上にできる（出撃準備の 2 択のボタン。1 行の 2 行目は今までの置き方のまま）。
import Phaser from 'phaser';
import { DEPTH, GAME_WIDTH, HUD_MARGIN } from '../config/game-config';
import { MENU_DISABLED_ALPHA, MENU_FILL_ALPHA, MENU_FILL_COLOR, MENU_FILL_PRESSED_ALPHA, MENU_INPUT_DELAY_MS, MENU_PAD_X, MENU_PAD_Y, MENU_SELECTED_COLOR, MENU_SELECTED_STROKE_PX, MENU_STROKE_ALPHA, MENU_STROKE_PX, MENU_SUB_PX, MENU_TWO_LINE_DY } from '../config/menu-config';
import { HUD_COLOR, HUD_COLOR_STRONG, HUD_FONT_DEBUG_PX, hudTextStyle } from '../config/ui-config';
import { EN_FIT_MIN_SCALE } from '../config/lang-config';
import type { TitleSkin } from '../config/title-layout-config';
import { isEn } from '../i18n/lang';
import { sfxUi } from '../systems/sfx-bus';

export interface MenuButtonSpec {
  /** 左上と大きさ */
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  titlePx: number;
  /** 2 行目（undefined なら 1 行。'' なら題を中央に置いたまま 2 行目の場所を取っておき、後から setSub で変えられる）。subPx の既定は MENU_SUB_PX */
  sub?: string;
  subPx?: number;
  /** 右端の文（Title の行の状態） */
  right?: string;
  rightPx?: number;
  rightColor?: string;
  /** left: Title の行（題は左上、2 行目は左下、right は右端の中央）。center: 題は中央、2 行目が空でなければ題を cy−MENU_TWO_LINE_DY、2 行目を cy+MENU_TWO_LINE_DY */
  align: 'left' | 'center' | 'card';
  /** 決定の時のボタンの音を鳴らさない（v0.7.1 IP2。試聴の場の案のボタン＝押した音が聞き比べる音の頭に重ならない） */
  silent?: boolean;
  /** left 揃えの題と 2 行目の上下の余白 px（v0.8.5 S4。Title の 7 任務の詰めた行＝ui/title-grid の titleRowLook。省けば MENU_PAD_Y） */
  padY?: number;
  /** 左右の余白 px（v0.11.0 S1。Title の言語のボタン。省けば MENU_PAD_X） */
  padX?: number;
  /** 矩形と字の物の名（v0.11.0 S1。画面の A/B が Title の言語のボタンを除く。省けば付けない） */
  name?: string;
  /** 見た目の組（v0.13.3。Title の一枚絵の上のボタン。省けば今の見た目） */
  skin?: TitleSkin;
  /** 題と 2 行目を余白の内に縮めて収める時の字の下限 px（v0.13.3。どちらの言語でも。省けば英語だけ 0.8 倍まで） */
  fitPx?: number;
  /** center 揃えの題と 1 行の 2 行目を、字の大きさに合わせて 1 つの塊に置く（v0.13.5。大きい題の「出撃」。省けば上下へ MENU_TWO_LINE_DY。2 行以上はいつも塊） */
  stack?: boolean;
  /** 押せる枠だけ＝字の物を作らない（v0.13.7。title は使わない） */
  bare?: boolean;
}

/** 左揃えの題・2 行目と右の文の間（英語の縮めの幅） */
const FIT_GAP = 16;

/** 英語の時だけ: 文が w px より広ければ縮める（EN_FIT_MIN_SCALE まで）。狭くなれば戻す。日本語の時は何もしない */
export function fitTextEn(t: Phaser.GameObjects.Text, w: number): Phaser.GameObjects.Text {
  if (isEn()) {
    const s = t.width > w && w > 0 ? Math.max(EN_FIT_MIN_SCALE, w / t.width) : 1;
    if (t.scaleX !== s || t.scaleY !== s) t.setScale(s);
  }
  return t;
}

/** 題と n 行の 2 行目の行の高さ（字の大きさの倍）と、押していない印（Phaser の pointer.id は 0 以上） */
const MENU_SUB_LINE = 1.2;
const NO_POINTER = -1;

export class MenuButton {
  private readonly rect: Phaser.GameObjects.Rectangle;
  private readonly texts: Phaser.GameObjects.Text[] = [];
  /** 題（bare なら無い） */
  private readonly titleText: Phaser.GameObjects.Text | null = null;
  private readonly subText: Phaser.GameObjects.Text | null = null;
  private readonly rightText: Phaser.GameObjects.Text | null = null;
  /** 英語の縮めの幅を出すための幅・余白・揃え */
  private readonly w: number;
  private readonly padX: number;
  private readonly align: 'left' | 'center' | 'card';
  private skin: TitleSkin | null;
  private readonly fitPx: number;
  private readonly titlePx: number;
  private readonly subPx: number;
  private readonly stack: boolean;
  /** center 揃えの中心 y（2 行目が空かどうかで題の y を切り替える）。left 揃えは NaN */
  private readonly centerY: number = NaN;
  private readonly timer: Phaser.Time.TimerEvent;
  private armed = false;
  private enabled = true;
  private selected = false;
  private pointerId = NO_POINTER;
  private readonly silent: boolean;

  constructor(
    private readonly scene: Phaser.Scene,
    spec: MenuButtonSpec,
    private readonly onTap: () => void,
    delayMs: number = MENU_INPUT_DELAY_MS,
  ) {
    const { x, y, w, h } = spec;
    this.silent = spec.silent === true;
    this.w = w;
    this.padX = spec.padX ?? MENU_PAD_X;
    this.align = spec.align;
    const padX = this.padX;
    const k = (this.skin = spec.skin ?? null);
    this.fitPx = spec.fitPx ?? 0;
    this.titlePx = spec.titlePx;
    this.subPx = spec.subPx ?? MENU_SUB_PX;
    this.stack = spec.stack === true;
    const strong = k?.text ?? HUD_COLOR_STRONG;
    const soft = k?.subText ?? HUD_COLOR;
    this.rect = scene.add
      .rectangle(x + w / 2, y + h / 2, w, h, k ? k.fill : MENU_FILL_COLOR, k ? k.fillA : MENU_FILL_ALPHA)
      .setStrokeStyle(MENU_STROKE_PX, k ? k.stroke : MENU_FILL_COLOR, k ? k.strokeA : MENU_STROKE_ALPHA)
      .setDepth(DEPTH.hud)
      .setInteractive();
    const add = (tx: number, ty: number, text: string, px: number, color: string, ox: number, oy: number): Phaser.GameObjects.Text => {
      const t = scene.add.text(tx, ty, text, hudTextStyle(px, color)).setOrigin(ox, oy).setDepth(DEPTH.hud + 1);
      this.texts.push(t);
      return t;
    };
    const subPx = this.subPx;
    if (spec.bare === true) this.centerY = NaN;
    else if (spec.align === 'card') {
      // 任務の札（v0.13.3）: 題は左下（1〜2 行）、2 行目は左上（番号）
      const padY = spec.padY ?? MENU_PAD_Y;
      this.titleText = add(x + padX, y + h - padY, spec.title, spec.titlePx, strong, 0, 1);
      if (spec.sub !== undefined) this.subText = add(x + padX, y + padY, spec.sub, subPx, soft, 0, 0);
    } else if (spec.align === 'left') {
      const padY = spec.padY ?? MENU_PAD_Y;
      this.titleText = add(x + padX, y + padY, spec.title, spec.titlePx, strong, 0, 0);
      if (spec.sub !== undefined) this.subText = add(x + padX, y + h - padY, spec.sub, subPx, soft, 0, 1);
    } else {
      const cx = x + w / 2;
      this.centerY = y + h / 2;
      this.titleText = add(cx, this.centerY, spec.title, spec.titlePx, strong, 0.5, 0.5);
      if (spec.sub !== undefined) this.subText = add(cx, this.centerY, spec.sub, subPx, soft, 0.5, 0.5);
      this.placeCenter(spec.sub ?? '');
    }
    if (spec.right !== undefined) this.rightText = add(x + w - padX, y + h / 2, spec.right, spec.rightPx ?? subPx, spec.rightColor ?? HUD_COLOR, 1, 0.5);
    if (spec.name !== undefined) {
      this.rect.setName(spec.name);
      for (const t of this.texts) t.setName(spec.name);
    }
    this.fit();

    this.timer = scene.time.delayedCall(delayMs, () => {
      this.armed = true;
    });
    this.rect.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, this.onDown, this);
    this.rect.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, this.onUp, this);
    // ボタンの外で離した: 取り消すだけ（GO の up が先に来るので、決定の後にここで二重に動くことはない）
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.onRelease, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onRelease, this);
  }

  /** 変わったときだけ。矩形と文字の α を 1 / MENU_DISABLED_ALPHA に。無効にしたら押下中も取り消す */
  setEnabled(v: boolean): void {
    if (v === this.enabled) return;
    this.enabled = v;
    const a = v ? 1 : MENU_DISABLED_ALPHA;
    this.rect.setAlpha(a);
    for (const t of this.texts) t.setAlpha(a);
    if (!v) this.release();
  }

  /** 濃さ（Result の現れ方。v0.13.6）。無効のボタンの薄さは掛けたまま。0 の間は押せない（Phaser は見えない物を当たりにしない） */
  setAlpha(a: number): void {
    const v = this.enabled ? a : a * MENU_DISABLED_ALPHA;
    this.rect.setAlpha(v);
    for (const t of this.texts) t.setAlpha(v);
  }

  /** 選んだ選択肢: 枠を太く白く（戻すと元の枠） */
  setSelected(v: boolean): void {
    if (v === this.selected) return;
    this.selected = v;
    const k = this.skin;
    if (v) this.rect.setStrokeStyle(MENU_SELECTED_STROKE_PX, k ? k.selStroke : MENU_SELECTED_COLOR, 1);
    else this.rect.setStrokeStyle(MENU_STROKE_PX, k ? k.stroke : MENU_FILL_COLOR, k ? k.strokeA : MENU_STROKE_ALPHA);
  }

  /** 題を変える（難易度の切り替えなど。変わったときだけ setText。v0.4.5） */
  setTitle(text: string): void {
    if (!this.titleText || this.titleText.text === text) return;
    this.titleText.setText(text);
    this.fit();
  }

  /** 2 行目を変える（作るときに sub を渡したボタンだけ。変わったときだけ setText。center 揃えは空なら題を中央へ） */
  setSub(text: string): void {
    if (!this.subText || this.subText.text === text) return;
    this.subText.setText(text);
    if (!Number.isNaN(this.centerY)) this.placeCenter(text);
    this.fit();
  }

  /** 見た目の組を替える（v0.13.5。出撃準備の「出撃」: 2 択を選ぶまでは硝子、選んだら琥珀） */
  setSkin(k: TitleSkin): void {
    this.skin = k;
    this.rect.setFillStyle(k.fill, k.fillA).setStrokeStyle(MENU_STROKE_PX, k.stroke, k.strokeA);
    this.ink(this.titleText, k.text ?? HUD_COLOR_STRONG);
    this.ink(this.subText, k.subText ?? HUD_COLOR);
  }
  private ink(t: Phaser.GameObjects.Text | null, c: string): void {
    if (t && t.style.color !== c) t.setColor(c); // 違う時だけ（描き直しは重い）
  }

  /** 文を中の幅に収める: fitPx のあるボタンはどちらの言語でも字の下限まで、ほかは英語だけ */
  private fit(): void {
    if (this.fitPx > 0) {
      const inner = this.w - 2 * this.padX;
      if (this.titleText) this.fitOne(this.titleText, this.titlePx, inner);
      if (this.subText) this.fitOne(this.subText, this.subPx, inner);
    } else if (isEn()) this.fitEn();
  }

  private fitOne(t: Phaser.GameObjects.Text, px: number, inner: number): void {
    const s = t.width > inner ? Math.max(Math.min(1, this.fitPx / px), inner / t.width) : 1;
    if (t.scaleX !== s) t.setScale(s);
  }

  /** 英語だけ: 中の幅（左右の余白を引く。左揃えの題と 2 行目は右の文と間も引く）に収める */
  private fitEn(): void {
    const inner = this.w - 2 * this.padX;
    const left = this.align === 'left' && this.rightText ? inner - this.rightText.width * this.rightText.scaleX - FIT_GAP : inner;
    if (this.rightText) fitTextEn(this.rightText, inner);
    if (this.titleText) fitTextEn(this.titleText, left);
    if (this.subText) fitTextEn(this.subText, left);
  }

  /** 題と 2 行目の右端の x（left 揃えの行。Title の達成の印が左の文を避ける＝ui/title-achieved。v0.9.0 IP2。作る時に 1 回読むだけ） */
  get titleRight(): number {
    const t = this.titleText;
    return t ? t.x + t.width * t.scaleX : this.rect.x; // 英語で縮めた時も（日本語は倍率 1＝今の width のまま）
  }
  get subRight(): number {
    return this.subText ? this.subText.x + this.subText.width * this.subText.scaleX : (this.titleText?.x ?? this.rect.x);
  }

  destroy(): void {
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.onRelease, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onRelease, this);
    this.timer.remove(false);
    this.rect.destroy();
    for (const t of this.texts) t.destroy();
    this.texts.length = 0;
  }

  /** center 揃えの題と 2 行目の y: 2 行目が空なら題を中央、1 行なら上下へ MENU_TWO_LINE_DY、n 行（と stack。v0.13.5）なら題と n 行を 1 つの塊として中央に */
  private placeCenter(sub: string): void {
    const n = sub === '' ? 0 : sub.split('\n').length;
    const h = n * this.subPx * MENU_SUB_LINE;
    const block = n > 1 || (n === 1 && this.stack);
    const up = n === 0 ? 0 : block ? h / 2 + 3 : MENU_TWO_LINE_DY;
    this.titleText?.setY(this.centerY - up);
    this.subText?.setY(this.centerY + (block ? (this.titlePx * MENU_SUB_LINE + h) / 2 - up : MENU_TWO_LINE_DY));
    if (n > 1) this.subText?.setAlign('center');
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (!this.armed || !this.enabled || this.pointerId !== NO_POINTER) return;
    this.pointerId = p.id;
    const k = this.skin;
    this.rect.setFillStyle(k ? k.pressFill : MENU_FILL_COLOR, k ? k.pressA : MENU_FILL_PRESSED_ALPHA);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (p.id !== this.pointerId) return;
    this.release();
    // touchcancel（コントロールセンター・着信など）も Phaser は離した扱いで GO の up を出すので、決定にしない
    if (!this.enabled || p.wasCanceled) return;
    if (!this.silent) sfxUi('ui_tap'); // ボタンの音（v0.7.1 S1。決定の時だけ＝無効・取り消しは鳴らない）
    this.onTap();
  }

  private onRelease(p: Phaser.Input.Pointer): void {
    if (p.id === this.pointerId) this.release();
  }

  private release(): void {
    if (this.pointerId === NO_POINTER) return;
    this.pointerId = NO_POINTER;
    const k = this.skin;
    this.rect.setFillStyle(k ? k.fill : MENU_FILL_COLOR, k ? k.fillA : MENU_FILL_ALPHA);
  }
}

/** 上中央にビルド番号（CLAUDE.md §3。DebugHud と同じ位置）。固定文字列なので 1 回だけ描く */
export function addBuildLabel(scene: Phaser.Scene): Phaser.GameObjects.Text {
  return scene.add
    .text(GAME_WIDTH / 2, HUD_MARGIN, import.meta.env.VITE_BUILD_LABEL, hudTextStyle(HUD_FONT_DEBUG_PX, HUD_COLOR))
    .setOrigin(0.5, 0)
    .setDepth(DEPTH.hud);
}

/** 折り返す文の style（CJK は単語の区切りが無いので advanced wrap が要る） */
export function menuWrapStyle(px: number, color: string, width: number): Phaser.Types.GameObjects.Text.TextStyle {
  return { ...hudTextStyle(px, color), wordWrap: { width, useAdvancedWrap: true } };
}
