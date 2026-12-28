// v0.7.0 IP1b（U4「沿岸砲もリメイクお願いします」）: 沿岸砲の絵を初めて使う時に 1 回だけ作る（鍵が既にあれば作らない。CLAUDE.md §7）。v0.13.15 から艦と同じ立体の絵（assets/relief-battery）。
// - tex-shore-battery: 真上から見た砲台（草木と擬装・土の堤・土嚢の輪・コンクリートの床と砲の座・弾薬の置き場）。一辺 BATTERY_ART_SIZE_M m を k px/m で。回らないので焼いた 1 枚。
// - tex-shore-gun: 回る砲（敵の赤の系統の装甲と砲身。陣営はこれで読む）。上が砲口、回り軸は箱の中心（原点の y は gunOriginY）。回るので光の描画の表つき。
import type Phaser from 'phaser';
import { BATTERY_ART_SIZE_M, BATTERY_GUN_LEN_M, BATTERY_GUN_TAIL_M, BATTERY_SHIELD_R } from '../config/blast-art-config';
import { RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { reliefBatteryBase, reliefBatteryGun } from './relief-battery';
import { paintAirRelief } from './relief-texture';

/** 砲の絵の幅と高さ m（装甲の幅・砲口から尾栓まで）と原点の y の割合（回り軸＝装甲の中心） */
export const GUN_TEX_W_M = BATTERY_SHIELD_R * 2 + 1;
export const GUN_TEX_H_M = BATTERY_GUN_LEN_M + BATTERY_GUN_TAIL_M + 1;
export const gunOriginY = (BATTERY_GUN_LEN_M + 0.5) / GUN_TEX_H_M;

/** 沿岸砲の 2 枚（初めて使う時に 1 回。鍵があれば何もしない）。返り値は世界の m に合わせる scale（1 px ＝ 1/k m） */
export function ensureShoreBatteryTextures(scene: Phaser.Scene): number {
  const k = RENDER_SCALE;
  const S = BATTERY_ART_SIZE_M;
  const none = (): void => undefined;
  if (!scene.textures.exists(TEXTURE_KEYS.shoreBattery)) paintAirRelief(scene, TEXTURE_KEYS.shoreBattery, Math.ceil(S * k), Math.ceil(S * k), 1, { lengthUnits: S, beamUnits: S }, 'land', (d, w, h, pad) => reliefBatteryBase(S, d, w, h, pad), none);
  if (!scene.textures.exists(TEXTURE_KEYS.shoreGun)) paintAirRelief(scene, TEXTURE_KEYS.shoreGun, Math.ceil(GUN_TEX_W_M * k), Math.ceil(GUN_TEX_H_M * k), 1, { lengthUnits: GUN_TEX_H_M, beamUnits: GUN_TEX_W_M }, 'shoreGun', (d, w, h, pad) => reliefBatteryGun(GUN_TEX_W_M, d, w, h, pad), none);
  return 1 / k;
}
