// Title の左上の入口（v0.9.0 S1 の「ストア」・v0.10.1 S1b の「殴り込み」）: 開いている端末だけ作る（閉じている端末には何も出さない＝Title は今と同じ）。v0.10.1 S1b で title-scene
// （300 行の目安）から分けた（ストアの作りは v0.9.0 S1 のまま）。
// - ストア: 13 任務を達成した端末か ?debug&store=1。右上の「曲」「音」と左右対称の 200 × 80。2 行目は財布の点。支度金は保存の達成で開いた端末に 1 回だけ（?debug&store では配らない）。
//   v0.10.2: ストアへもいつも {} を渡す（ストアは編成の画面から来た時に味方のタブと戻り先を受け取る＝省くと前回の物が残る）。
// - 殴り込み: 13 任務を達成した端末か ?debug&raidopen（systems/raid-entry）。ストアの右（ストアが無ければストアの場所）。2 行目は届いた面。行き先の編成の画面へはいつも {} を渡す。
import type Phaser from 'phaser';
import { SCENE_KEYS } from '../config/game-config';
import type { GameData } from '../config/game-data';
import { TITLE_RAID_JA, TITLE_RAID_PX, TITLE_RAID_RECT, TITLE_RAID_RECT_ALONE, TITLE_RAID_SUB_PX } from '../config/raid-menu-config';
import { TITLE_STORE_JA, TITLE_STORE_PX, TITLE_STORE_RECT, TITLE_STORE_SUB_PX } from '../config/store-layout-config';
import { raidIsOpen } from '../systems/raid-entry';
import { loadRaidProgress } from '../systems/raid-storage';
import { storeIsOpen } from '../systems/sortie-loadout';
import { grantStoreOpening, loadStoreState } from '../systems/store-storage';
import { MenuButton } from './menu-ui';
import { raidTitleSubJa } from './raid-menu-texts';
import { formatPoints } from './store-texts';
import { isEn, pick } from '../i18n/lang';
import { EN_TITLE } from '../i18n/en/title';
import { storePointsEn } from './title-en';

/** 左上の入口を作る（作った物を返す。壊すのは Title の SHUTDOWN）。go はシーンの鍵と渡す物で Title が遷移する（二重遷移の防止は Title） */
export function addTitleCorner(scene: Phaser.Scene, data: GameData, go: (sceneKey: string, init?: object) => void): MenuButton[] {
  const out: MenuButton[] = [];
  const storeOpen = storeIsOpen(data);
  if (storeOpen) {
    grantStoreOpening(data);
    const sub = isEn() ? storePointsEn(loadStoreState(data).points) : `${formatPoints(loadStoreState(data).points)} 点`;
    out.push(new MenuButton(scene, { ...TITLE_STORE_RECT, title: pick(TITLE_STORE_JA, EN_TITLE.store), titlePx: TITLE_STORE_PX, sub, subPx: TITLE_STORE_SUB_PX, align: 'center' }, () => go(SCENE_KEYS.store, {})));
  }
  if (raidIsOpen(data)) {
    const r = storeOpen ? TITLE_RAID_RECT : TITLE_RAID_RECT_ALONE;
    const sub = isEn() ? EN_TITLE.raidReached(loadRaidProgress().reached) : raidTitleSubJa(loadRaidProgress().reached);
    out.push(new MenuButton(scene, { ...r, title: pick(TITLE_RAID_JA, EN_TITLE.raid), titlePx: TITLE_RAID_PX, sub, subPx: TITLE_RAID_SUB_PX, align: 'center' }, () => go(SCENE_KEYS.raidMenu, {})));
  }
  return out;
}
