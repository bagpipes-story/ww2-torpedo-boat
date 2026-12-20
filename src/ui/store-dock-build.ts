// ストアの殴り込みのタブのドックを組む（v0.13.1 IP4-1 で scenes/store-scene から移した＝中身は同じ。300 行の目安）: 岸壁の絵の 1 枚（右の列の上端から）と、ドックの 1 行（配備した艦は
// 出撃する艦〔IP4-1 の fit〕の味方の青い絵を同じ縮尺で・次の改装の影）。作るのはストアの画面の create の 1 回だけ（§7）。
import type Phaser from 'phaser';
import { DEPTH, RENDER_SCALE } from '../config/game-config';
import { getEnemyRecord, type GameData } from '../config/game-data';
import { allyTierTextureKey, type AllyTierArtId } from '../config/ally-tier-art-config';
import { raidTierRecordId } from '../config/raid-class-upgrades';
import { getRaidRules } from '../config/raid-data';
import { DOCK_CLASS_JA, DOCK_EMPTY_JA, STORE_DOCK_GAP_Y, STORE_DOCK_H } from '../config/store-dock-config';
import { storeDockRect } from '../config/store-layout-config';
import { ensureAllyTierTextures } from '../assets/ally-tier-art';
import { DOCK_PANEL_KEY, ensureDockTextures } from '../assets/dock-art';
import { DOCK_EN } from '../i18n/en/store';
import { pick } from '../i18n/lang';
import { StoreDockRow, type StoreDockShip } from './store-dock';
import { storeDockGhostTier, type StoreEntry } from './store-entries';

/** ドックの岸壁の絵（1 枚。右の列の上端から）。v0.13.1 S2: ドックにいる段の艦の絵（軽巡・重巡・戦艦・水上機母艦）を初めて使う時に 1 回 */
export function addStoreDockPanel(scene: Phaser.Scene, data: GameData, width: number, rows: number, tiers: readonly AllyTierArtId[]): Phaser.GameObjects.Image {
  const r0 = storeDockRect(0, width);
  ensureDockTextures(scene, data, getRaidRules(data).allies.enemyId, r0.w, rows);
  ensureAllyTierTextures(scene, data, tiers);
  const h = rows * STORE_DOCK_H + (rows - 1) * STORE_DOCK_GAP_Y;
  return scene.add.image(r0.x + r0.w / 2, r0.y + h / 2, DOCK_PANEL_KEY).setScale(1 / RENDER_SCALE).setDepth(DEPTH.hud - 2);
}

/** ドックの 1 行（配備した艦は出撃する艦の段の味方の青い絵を同じ縮尺で。v0.13.1 S2: 改装で艦が替わる・IP4-1: 替えた艦） */
export function addStoreDock(scene: Phaser.Scene, data: GameData, width: number, e: StoreEntry, state: string, color: string, onTap: () => void): StoreDockRow {
  const ship = e.fit;
  const art = (t: AllyTierArtId | null): StoreDockShip | null => {
    if (t === null) return null;
    const rec = getEnemyRecord(data, raidTierRecordId(getRaidRules(data), t));
    return { key: allyTierTextureKey(t), lengthM: rec.length_m, beamM: rec.beam_m };
  };
  const cls = ship !== null ? pick(DOCK_CLASS_JA[ship], DOCK_EN.cls[ship]) : pick(DOCK_EMPTY_JA, DOCK_EN.empty);
  const spec = { rect: storeDockRect(e.dock - 1, width), n: e.dock, cls, state, stateColor: color, ship: art(ship), ghost: art(storeDockGhostTier(e)), spriteScale: data.hitRateModel.world.sprite_scale };
  return new StoreDockRow(scene, spec, onTap); // IP3-4b: 次の改装の影（ghost）も同じ縮尺で
}
