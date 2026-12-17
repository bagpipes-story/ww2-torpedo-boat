// ストアの画面（scenes/store-scene）の右下の主ボタン（v0.13.1 S2 で分けた）: ふだんは 1 つ（交換する・配備する・軽巡へ改装…）。重巡のドック（ユーザーの要望
// 「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるように」の最終段＝どちらか 1 つ）を選んだ時だけ 2 つ（上 戦艦へ改装・下 水上機母艦へ改装）。
// 1 つと 2 つの並びが替わる時だけ作り直す（品を選んだ時＝押した時だけ。§7 の毎フレームの作り直しはしない）。押した時の 2 回押しは scene が持つ（confirm のタイマー）。
import type Phaser from 'phaser';
import { STORE_ACTION_PAIR_PX, STORE_ACTION_PX, storeActionPairRect, storeActionRect } from '../config/store-layout-config';
import { MenuButton } from './menu-ui';
import type { StoreEntryAction } from './store-entries';

export class StoreActions {
  private main: MenuButton;
  private alt: MenuButton | null = null;
  private pair = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly width: number,
    private readonly onTap: (which: 0 | 1) => void,
  ) {
    this.main = this.make(false, 0);
  }

  private make(pair: boolean, k: 0 | 1): MenuButton {
    const r = pair ? storeActionPairRect(this.width, k) : storeActionRect(this.width);
    return new MenuButton(this.scene, { ...r, title: '', titlePx: pair ? STORE_ACTION_PAIR_PX : STORE_ACTION_PX, sub: '', align: 'center' }, () => this.onTap(k));
  }

  /** 1 つか 2 つか（替わる時だけ作り直す） */
  layout(pair: boolean): void {
    if (pair === this.pair) return;
    this.pair = pair;
    this.main.destroy();
    this.alt?.destroy();
    this.alt = null;
    this.main = this.make(pair, 0);
    if (pair) this.alt = this.make(true, 1);
  }

  /** k 番目のボタンの中身（2 つ目は 2 つの並びの時だけ） */
  set(k: 0 | 1, v: StoreEntryAction): void {
    const b = k === 0 ? this.main : this.alt;
    if (!b) return;
    b.setTitle(v.title);
    b.setSub(v.sub);
    b.setEnabled(v.enabled);
  }

  /** 2 回押しの 1 回目（題と 2 行目だけ替える） */
  confirm(k: 0 | 1, title: string, sub: string): void {
    const b = k === 0 ? this.main : this.alt;
    b?.setTitle(title);
    b?.setSub(sub);
  }

  destroy(): void {
    this.main.destroy();
    this.alt?.destroy();
    this.alt = null;
  }
}
