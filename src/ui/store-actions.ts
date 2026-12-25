// ストアの右下の主ボタン（v0.13.1 S2。v0.13.7 で作り直した）: どのタブでもいつも同じ所に 1 つ。今する事は琥珀・外すとドックへは硝子・点が足りない時は値段に対する財布の割合・
// する事が無い時は薄い字・まだのご褒美は金の縁と杯（見た目の決めは ui/store-action-view）。1 回目の押しは白い枠と 3 秒で縮む帯＝待つ時計はこの帯 1 つ（縮み切ったコマでシーンが取り消す。帯が空なのに押せば交換、が無い）。
// v0.13.9: 高さは作る時に渡す（殴り込みのタブは強化の札と同じ 116・艇の装備のタブは 88 のまま＝字と帯の置き方は高さから）。
// v0.13.6 までの重巡のドックの 2 つ目のボタン（alt）は、改装の道の札で選ぶ形に替えたので無い（alt はいつも null）。押せる枠は 1 つの MenuButton のまま（題は大きさの違う字を上に置く）。
import type Phaser from 'phaser';
import { addTrophyImage } from '../assets/trophy-art';
import { DEPTH } from '../config/game-config';
import { MENU_DISABLED_ALPHA } from '../config/menu-config';
import { STAGE_ACTION as A, STAGE_ACTION_H, STAGE_AMBER, STAGE_COL, STORE_ART_NAME, STORE_SKIN_DONE, STORE_SKIN_REWARD, STORE_SKIN_SHORT, STORE_SKIN_USE, stageActionRect, type StageRect } from '../config/store-stage-config';
import { TITLE_SKIN_GOLD, type TitleSkin } from '../config/title-layout-config';
import { MenuButton } from './menu-ui';
import type { StoreActionLook, StoreActionView } from './store-action-view';
import { StoreLabel } from './store-label';

export type { StoreActionLook, StoreActionView } from './store-action-view';

interface Look {
  readonly skin: TitleSkin;
  readonly title: number;
  readonly sub: number;
  readonly bold: boolean;
  /** 2 行目も太字（足りない時の「あと N 点」） */
  readonly boldSub?: boolean;
  /** 題と 2 行目の中心の y（ボタンの上端から）と中心の x・幅（省けばボタンの中央と幅いっぱい） */
  readonly ys: readonly [number, number];
  readonly cx?: number;
  readonly w?: number;
}
/** 2 行の塊の置き方（題と 2 行目の大きさから） */
const stack = (h: number, title: number, sub: number): readonly [number, number] => [h / 2 - sub * 0.72, h / 2 + title * 0.66];
/** 高さ H のボタンの見た目の組（ご褒美は艇の装備のタブだけ＝88 の置き方のまま） */
const lookOf = (H: number): Readonly<Record<StoreActionLook, Look>> => ({
  gold: { skin: TITLE_SKIN_GOLD, title: A.titlePx, sub: A.subPx, bold: true, ys: stack(H, A.titlePx, A.subPx) },
  glass: { skin: STORE_SKIN_USE, title: A.glassPx, sub: A.glassSubPx, bold: false, ys: stack(H, A.glassPx, A.glassSubPx) },
  short: { skin: STORE_SKIN_SHORT, title: A.shortPx, sub: A.shortSubPx, bold: false, boldSub: true, ys: [H / 2 - 18, H / 2 + 15] },
  done: { skin: STORE_SKIN_DONE, title: A.donePx, sub: A.glassSubPx, bold: false, ys: stack(H, A.donePx, A.glassSubPx) },
  reward: { skin: STORE_SKIN_REWARD, title: A.rewardPx, sub: A.rewardSubPx, bold: true, ys: [30, 61], cx: A.rewardCx, w: A.rewardW },
});
const PAD = 10;

export class StoreActions {
  readonly main: MenuButton;
  /** 2 つ目のボタンは無い（道具と試験が見る） */
  readonly alt: MenuButton | null = null;
  private readonly r: StageRect;
  /** 見た目ごとの題と 2 行目（初めて使う時に作る） */
  private readonly texts = new Map<StoreActionLook, readonly [StoreLabel, StoreLabel]>();
  private readonly gauge: Phaser.GameObjects.Graphics;
  private readonly track: Phaser.GameObjects.Rectangle;
  private readonly bar: Phaser.GameObjects.Rectangle;
  private cup?: Phaser.GameObjects.Image;
  /** 縮んでいる帯（1 回目の押しの間だけ） */
  private run: Phaser.Tweens.Tween | null = null;
  private look: StoreActionLook | null = null;
  private readonly looks: Readonly<Record<StoreActionLook, Look>>;

  constructor(private readonly scene: Phaser.Scene, width: number, onTap: () => void, h: number = STAGE_ACTION_H) {
    const r = (this.r = { ...stageActionRect(width), h });
    this.looks = lookOf(h);
    this.main = new MenuButton(scene, { ...r, title: '', titlePx: A.titlePx, align: 'center', skin: TITLE_SKIN_GOLD, bare: true }, onTap);
    this.gauge = scene.add.graphics().setDepth(DEPTH.hud + 0.2);
    const line = (color: number, a: number): Phaser.GameObjects.Rectangle =>
      scene.add.rectangle(r.x + A.barPad, r.y + r.h - A.barUp, r.w - 2 * A.barPad, A.barH, color, a).setOrigin(0, 0).setDepth(DEPTH.hud + 0.3).setName(STORE_ART_NAME).setVisible(false);
    this.track = line(0x1b1206, 0.3);
    this.bar = line(0xffffff, 1);
  }

  /** 主ボタンの中身（選んだ物が替わった時と取り消し） */
  set(v: StoreActionView): void {
    this.stopBar();
    this.main.setSelected(false);
    if (this.look !== v.look) this.main.setSkin(this.looks[v.look].skin);
    this.look = v.look;
    this.write(v.title, v.sub);
    // 押せない時も字は薄くしない（足りない・済み・ご褒美は見た目で分かる）
    this.main.setEnabled(v.enabled);
    if (!v.enabled) this.main.setAlpha(1 / MENU_DISABLED_ALPHA);
    this.gauge.clear();
    if (v.look === 'short') this.short(v.ratio ?? 0);
    if (v.look === 'reward') this.cup ??= addTrophyImage(this.scene, this.r.x + A.cupX, this.r.y + (this.r.h - A.cupPx) / 2, A.cupPx, DEPTH.hud + 1);
    this.cup?.setVisible(v.look === 'reward');
  }

  /** 2 回押しの 1 回目: 題と 2 行目を替え、白い枠と ms で縮む帯を出す。縮み切ったら onLapse（set か destroy で止めれば呼ばない） */
  confirm(title: string, sub: string, ms: number, onLapse: () => void): void {
    this.stopBar();
    this.write(title, sub);
    this.main.setSelected(true);
    this.track.setVisible(true);
    this.bar.setVisible(true).setScale(1, 1);
    this.run = this.scene.tweens.add({
      targets: this.bar, scaleX: 0, duration: ms, ease: 'Linear',
      onComplete: () => {
        this.run = null;
        onLapse();
      },
    });
  }

  destroy(): void {
    this.stopBar();
    this.main.destroy();
    for (const pair of this.texts.values()) for (const t of pair) t.destroy();
    this.texts.clear();
    this.gauge.destroy();
    this.track.destroy();
    this.bar.destroy();
    this.cup?.destroy();
  }

  private stopBar(): void {
    this.run?.remove();
    this.run = null;
    this.track.setVisible(false);
    this.bar.setVisible(false);
  }

  /** 今の見た目の字に入れ、ほかの見た目の字を隠す */
  private write(title: string, sub: string): void {
    const look = this.look ?? 'gold';
    const k = this.looks[look];
    const w = k.w ?? this.r.w - 2 * PAD;
    let pair = this.texts.get(look);
    if (!pair) {
      const x = this.r.x + (k.cx ?? this.r.w / 2);
      const flat = look === 'gold';
      const add = (dy: number, px: number, color: string, bold: boolean): StoreLabel => new StoreLabel(this.scene, x, this.r.y + dy, px, color, { align: 'center', v: 'mid', bold, flat });
      pair = [add(k.ys[0], k.title, k.skin.text ?? STAGE_COL.text, k.bold), add(k.ys[1], k.sub, k.skin.subText ?? STAGE_COL.soft, k.boldSub === true)];
      this.texts.set(look, pair);
    }
    for (const [id, p] of this.texts) for (const t of p) t.show(id === look);
    pair[0].set(title, w, 16 / k.title);
    pair[1].set(sub, w, 16 / k.sub);
  }

  /** 足りない時: 財布の割合だけ暖かい地と、下の帯 */
  private short(u: number): void {
    const r = this.r;
    const g = this.gauge;
    const w = (r.w - 2) * u;
    const y = r.y + r.h - A.gaugeH - 1;
    g.fillGradientStyle(0xf2b04c, 0xf2b04c, 0xf2b04c, 0xf2b04c, 0.1, 0.24, 0.1, 0.24).fillRect(r.x + 1, r.y + 1, w, r.h - A.gaugeH - 2);
    g.fillStyle(0xf2b04c, A.gaugeA).fillRect(r.x + 1, y, r.w - 2, A.gaugeH);
    g.fillStyle(STAGE_AMBER, 1).fillRect(r.x + 1, y, w, A.gaugeH);
  }
}
