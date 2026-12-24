// ストアの画面（scenes/store-scene）とタブの中身の間の約束（v0.13.7）: シーンは流れ（選ぶ・2 回押し・保存・作り直し）だけを持ち、タブは StoreTabView を満たして自分の絵と札を持つ。
// 艇の装備は ui/store-gear-view、殴り込みは ui/store-raid-view。型だけ＝何も動かない（tests が node で読める）。
import type Phaser from 'phaser';
import type { GameData } from '../config/game-data';
import type { RaidTierId } from '../core/raid-refit';
import type { StoreState } from '../core/store';
import type { StoreEntry } from './store-entries';

/** シーンがタブへ渡す物（create で 1 回。中の値は作り直しまで変わらない） */
export interface StoreHost {
  readonly scene: Phaser.Scene;
  readonly data: GameData;
  /** 画面の論理の幅（1280〜1584） */
  readonly width: number;
  readonly entries: readonly StoreEntry[];
  readonly state: StoreState;
  /** ご褒美の進み（n / 13） */
  readonly progress: { readonly done: number; readonly total: number };
  /** 作り直しの前の札の帯の左端の札の番号（初めては 0。選んだ札が見える所まで動かすのはタブの側） */
  readonly first: number;
  /** 品を選ぶ（＝ scene.select(i)。表の順の番号） */
  pick(i: number): void;
  /** 主ボタンが行う改装（重巡のドック: 0＝戦艦・1＝水上機母艦） */
  branch(k: 0 | 1): void;
  /** 持っている艦級へ替える（無料。null は取り消し） */
  armSwitch(t: RaidTierId | null): void;
}

/** 札の 1 枚（道具と試験は rect に pointerdown／up を出す＝座標が無ければ押したとみなす） */
export interface StoreTabCard {
  readonly rect: Phaser.GameObjects.Rectangle;
}

/** タブの中身がシーンに見せる物 */
export interface StoreTabView {
  /** 番号は entries と同じ（表の順） */
  readonly cards: readonly StoreTabCard[];
  /** 選んだ品が替わった（押した時だけ） */
  show(i: number): void;
  /** 2 回押しの 1 回目（price ≥ 0）・取り消し（−1）。k は改装の 2 択 */
  preview(price: number, k: 0 | 1): void;
  /** 札の帯の左端の札の番号（作り直しへ渡す。滑っている途中は止まる先） */
  scroll(): number;
  destroy(): void;
}
