// 任務の絵を画面の裏で作る 1 本の列（v0.13.17）: 礁と浅瀬 → 壕と崖の陰 → 沿岸砲 → 陸 → 暴風。選択画面（systems/title-bake）と出撃準備の画面が同じ仕事を続け（prepareMissionArt → stepMissionArt）、
// 急いで出撃した時は任務の中で 陸と壕の残り を続ける（growMissionArt。1 コマに 1 回だけ＝2 つの持ち主〔systems/land-fx・evac-terrain〕が呼んでも仕事は重ならない）。
// 時間が余れば次の絵へ進む（前は 1 コマに 1 種類の 1 切れ＝礁の間の 3 秒、陸が始まらなかった）。別の任務の絵は prepare が捨て、任務でない画面（殴り込み・編成・ストア）は dropMissionArt で全部下ろす。
import type Phaser from 'phaser';
import { MISSION_ART_PLAY } from '../config/mission-art-config';
import { frameBetweenMs, frameNo, frameRoomMs } from '../systems/frame-clock';
import { gfxLevel } from '../systems/gfx-level';
import { prepareBatteryArt, stepBatteryPrep } from './battery-art';
import { docksWanting, prepareEvacArt, stepEvacArtPrep, type EvacShelterView } from './evac-terrain-art';
import { fxArtDone } from './fx-art-queue';
import { dropLand, landWanting, prepareLand, stepLand, type LandEye } from './land-art';
import type { LandSource } from './land-source';
import { prepareShoals, stepShoalPrep, type ShoalSource } from './shoal-art';
import { prepareStorm, stepStormPrep } from './storm-art';

/** 任務の値（WorldSetup が満たす） */
export interface MissionArtSource extends LandSource {
  readonly mission: LandSource['mission'] & ShoalSource;
  readonly evac?: LandSource['evac'] & { readonly params: { readonly shelters: readonly EvacShelterView[] } };
  readonly storm: unknown;
}

/** 任務の絵の仕事を用意する（同じ任務なら続きから。ほかの任務の絵と作りかけは捨てる） */
export function prepareMissionArt(scene: Phaser.Scene, s: MissionArtSource): void {
  prepareShoals(scene, s.mission);
  prepareEvacArt(scene, s.evac?.params.shelters, s.mission.bounds.height, s.playerStart?.x);
  prepareBatteryArt(scene, s.shoreBatteries.map((b) => b.gun.id));
  prepareLand(scene, s);
  prepareStorm(scene, s.storm !== null);
}
/** 1 切れ: 任務の中で続きを作れる陸は後（沿岸砲と暴風は出撃の時に作り切る。暴風のある任務に陸は無い） */
const one = (scene: Phaser.Scene, land: boolean): boolean => stepShoalPrep(scene) || stepEvacArtPrep(scene, 0) || stepBatteryPrep() || (land && stepLand(scene, 0)) || stepStormPrep();
/** 約 ms ミリ秒ぶん進める。残りがあれば真。起動の後の絵の列（assets/fx-art-queue。残りは出撃の時に作り切る）が済むまで陸は待つ＝出撃の止まりを延ばさない */
export function stepMissionArt(scene: Phaser.Scene, ms: number): boolean {
  const t0 = performance.now(), land = fxArtDone(scene.game);
  do if (!one(scene, land)) return !land;
  while (performance.now() - t0 < ms);
  return true;
}
/** 任務でない画面: 絵と仕事を全部下ろす（GPU の絵 約 20 MB） */
export function dropMissionArt(scene: Phaser.Scene): void {
  prepareShoals(scene, { shallows: [], coast: null, bounds: { width: 1, height: 1 } });
  prepareEvacArt(scene, undefined, 0);
  prepareBatteryArt(scene, []);
  dropLand(scene);
  prepareStorm(scene, false);
}

let grownAt = -1;
let heavy = false;
/** 前のコマ、任務の中で下限より長く焼いていたか（絵の重さの段が、その遅さを数えないように。systems/world-art） */
export const missionArtHeavy = (): boolean => heavy;
/** 任務の中の残り: 見えている陸 → 壕と崖の陰 → 残りの陸。コマの余りだけ（遅れたコマの間は下限だけ）。eye は自艇の位置（陸を焼く順） */
export function growMissionArt(scene: Phaser.Scene, eye?: LandEye): void {
  const frame = frameNo();
  if (frame > 0 && frame === grownAt) return;
  grownAt = frame;
  const seen = landWanting(eye), room = MISSION_ART_PLAY[seen || docksWanting() ? 0 : 1], least = room[1];
  const ms = gfxLevel.late(frameBetweenMs()) ? least : frameRoomMs(room);
  const t0 = performance.now();
  heavy = ms > least;
  do if (!((seen && stepLand(scene, 0, eye)) || stepEvacArtPrep(scene, 0) || stepLand(scene, 0, eye))) { heavy = false; return; }
  while (performance.now() - t0 < ms);
}
/** 任務の終わり */
export function endMissionArtGrowth(): void {
  heavy = false;
}
