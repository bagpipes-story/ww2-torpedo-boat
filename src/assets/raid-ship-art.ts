// 殴り込みモード（v0.10.1 S1a）の艦と艇の絵の用意: 絵は任務の物をそのまま使う（扶桑型・最上は us_05 の列から、護衛の陽炎型は us_02 から、味方の青いフレッチャー級は us_07 から、
// Elco 80 は us_02 の自艇から、どれも Boot が作る）。任務の表が変わってまだ無い鍵だけ、ここで同じ描き方・同じ寸法（記録 × sprite_scale）で 1 回だけ作る。
// 戦闘の始めに 1 回（scenes/raid-scene の create）。v0.10.4 S1 から殴り込みだけの艦（金剛型・大和型・妙高型・長良型＝tex-battleship-kongo などの新しい鍵。ship-art-config の表）を
// その面に出る時にここで作る（Boot は作らない＝13 任務の起動は同じ。S1 で 10 面の 4 枚が約 60 ms・1 回だけ）。v0.10.4 S2c の水上機母艦 日進（tex-tender-nisshin）も同じ（10 面は 5 枚）。
import type Phaser from 'phaser';
import { boatTextureKey } from '../config/game-config';
import { getBoatRecord, getEnemyRecord, type GameData } from '../config/game-data';
import type { AllyTierArtId } from '../config/ally-tier-art-config';
import { RESCUE_TEX_ALLY_SHIP } from '../config/rescue-art-config';
import { shipArtKey } from '../config/ship-art-config';
import { RAID_TIER_IDS } from '../core/raid-refit';
import type { RaidSetup } from '../core/raid-types';
import { ensureAllyTierTextures } from './ally-tier-art';
import { generatePlayerBoatTexture } from './boat-art';
import { generateDestroyerTexture, paintAllyFletcherTexture } from './destroyer-art';
import { releaseScratch } from './relief-field';

/**
 * 戦闘に要る絵の鍵のうち無い物を作る（艇・敵の艦の記録ごと・味方の駆逐艦）。作った数を返す。
 * v0.13.1 S2: tiers（出撃の味方の艦ごとの段。core/raid-refit の RAID_TIER_*）があれば、駆逐艦でない段の絵も（assets/ally-tier-art。その夜の段だけ・1 回）
 */
export function ensureRaidTextures(scene: Phaser.Scene, data: GameData, setup: RaidSetup, tiers?: readonly number[]): number {
  const k = data.hitRateModel.world.sprite_scale;
  let made = 0;
  const boatKey = boatTextureKey(setup.rules.player.boatId);
  if (!scene.textures.exists(boatKey)) {
    const b = getBoatRecord(data, setup.rules.player.boatId);
    generatePlayerBoatTexture(scene, { lengthUnits: b.length_m * k, beamUnits: b.beam_m * k }, boatKey);
    made++;
  }
  for (const kit of setup.stage.kits) {
    const key = shipArtKey(kit.enemyId);
    if (scene.textures.exists(key)) continue;
    const r = getEnemyRecord(data, kit.enemyId);
    generateDestroyerTexture(scene, { lengthUnits: r.length_m * k, beamUnits: r.beam_m * k }, key);
    made++;
  }
  if (!scene.textures.exists(RESCUE_TEX_ALLY_SHIP)) {
    const r = getEnemyRecord(data, setup.rules.allies.enemyId);
    paintAllyFletcherTexture(scene, { lengthUnits: r.length_m * k, beamUnits: r.beam_m * k }, RESCUE_TEX_ALLY_SHIP);
    made++;
  }
  if (tiers !== undefined) {
    const ids: AllyTierArtId[] = [];
    for (const t of tiers) {
      const id = RAID_TIER_IDS[t];
      if (id !== undefined && id !== 'dd' && !ids.includes(id)) ids.push(id);
    }
    made += ensureAllyTierTextures(scene, data, ids);
  }
  releaseScratch(); // 絵を作る作業の配列を手放す
  return made;
}
