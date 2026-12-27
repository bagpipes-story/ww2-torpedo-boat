// v0.13.1 S2（殴り込みの友軍艦の改装の段。ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるように」・決め U-A20「照明弾と嫌がらせ」）:
// 段ごとの艦の絵（軽巡 クリーブランド級・重巡 バルチモア級・戦艦 ノースカロライナ級・水上機母艦 カーチス。駆逐艦の段は今の味方の青いフレッチャー級）と、
// 水上機母艦の飛行艇 ブラックキャット（黒い PBY）の絵。艦は殴り込みの敵の艦と同じ描き方（assets/capital-*）を味方の青で、寸法は記録 × sprite_scale（当たりと同じ大きさ）× 密度 2。
// 初めて使う時に 1 回だけ（ストアの殴り込みのタブのドックと、殴り込みの戦闘の始め＝その夜の段だけ）。Boot は作らない（13 任務の起動は同じ）。毎フレームは呼ばない。
import type Phaser from 'phaser';
import { RENDER_SCALE } from '../config/game-config';
import { ALLY_TIER_TEX, BLACK_CAT_LENGTH_M, BLACK_CAT_SPAN_M, BLACK_CAT_TEX, BLACK_CAT_TEX_DENSITY, type AllyTierArtId } from '../config/ally-tier-art-config';
import { BLACK_CAT_BLISTER, BLACK_CAT_DARK, BLACK_CAT_LAYOUT } from '../config/aircraft-art-config';
import { getEnemyRecord, type GameData } from '../config/game-data';
import { getRaidRules } from '../config/raid-data';
import { paintAllyCapitalTexture, paintAllyFletcherTexture } from './destroyer-art';
import { paintAircraftShadow } from './aircraft-art';
import { reliefAircraft } from './relief-aircraft';
import { paintAirRelief } from './relief-texture';
import { NIGHT_PLANE_COLOR, RELIEF_PALETTES } from '../config/relief-art-config';
import { MAT } from './relief-field';

const ALL_TIERS: readonly AllyTierArtId[] = ['dd', 'cl', 'ca', 'bb', 'av'];

/** 段の艦の絵のうち無い物を作る（tiers は使う段。無ければ全部）。作った数を返す */
export function ensureAllyTierTextures(scene: Phaser.Scene, data: GameData, tiers: readonly AllyTierArtId[] = ALL_TIERS): number {
  const al = getRaidRules(data).allies;
  const k = data.hitRateModel.world.sprite_scale;
  let made = 0;
  for (const t of tiers) {
    const key = ALLY_TIER_TEX[t];
    if (scene.textures.exists(key)) continue;
    const r = getEnemyRecord(data, t === 'dd' ? al.enemyId : al.refits[t].enemyId);
    const spec = { lengthUnits: r.length_m * k, beamUnits: r.beam_m * k };
    if (t === 'dd') paintAllyFletcherTexture(scene, spec, key);
    else paintAllyCapitalTexture(scene, spec, key);
    made++;
  }
  return made;
}

/** ブラックキャットの絵の論理の寸法（世界単位: 翼幅 × 全長 × sprite_scale） */
export function blackCatUnits(spriteScale: number): { span: number; len: number } {
  return { span: BLACK_CAT_SPAN_M * spriteScale, len: BLACK_CAT_LENGTH_M * spriteScale };
}

/** ブラックキャットの絵（水上機母艦のいる夜に 1 回）。表示は 1 / (RENDER_SCALE × BLACK_CAT_TEX_DENSITY)。ほかの機と同じ立体の絵（assets/relief-aircraft）で、明るい灰青と淡い縁＝照らされた波の上でも形が読める */
export function ensureBlackCatTexture(scene: Phaser.Scene, spriteScale: number): void {
  if (scene.textures.exists(BLACK_CAT_TEX)) return;
  const { span, len } = blackCatUnits(spriteScale);
  const s = RENDER_SCALE * BLACK_CAT_TEX_DENSITY;
  const [w, h] = [Math.ceil(span * s), Math.ceil(len * s)];
  const model = { lay: BLACK_CAT_LAYOUT, span, len, blister: BLACK_CAT_BLISTER, dark: BLACK_CAT_DARK, marks: false };
  const pal = RELIEF_PALETTES.ally.map((c, i) => (i === MAT.plane ? NIGHT_PLANE_COLOR : c));
  paintAirRelief(scene, BLACK_CAT_TEX, w, h, BLACK_CAT_TEX_DENSITY, { lengthUnits: len, beamUnits: span }, 'nightPlane', (d, rw, rh, pad) => reliefAircraft(model, pal, d, rw, rh, pad), (mask) => paintAircraftShadow(scene, BLACK_CAT_TEX, mask, w, h));
}
