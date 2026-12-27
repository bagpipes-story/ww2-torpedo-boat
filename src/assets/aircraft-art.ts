// 機の絵（v0.7.0 S2b の鍵・寸法・呼び口のまま）: 味方機 tex-aircraft（us_02 の誤射の機＝SBD 級・青）は Boot で 1 回、敵機 tex-aircraft-enemy は Boot で既定の形を 1 回描き、任務の世界を作る時に paintMissionAircraft が
// その任務の機の種類（data の id → aircraft-art-config の表）で 1 回だけ描き直す（1 任務 1 回）。凍結の air-strike-flight・patrol-air・enemy-seaplane・world-arms（残骸）が同じ鍵 1 つを使うので鍵は増やさない。
// v0.13.15: 艦と同じ立体の絵（assets/relief-aircraft）にし、光の描画の表（customData.lit）と、海に落ちる柔らかい影の絵（鍵 ＋ '-shadow'）も作る。機と影の持ち主は systems/aircraft-fx。
import type Phaser from 'phaser';
import { RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { AIRCRAFT_LENGTH_UNITS, AIRCRAFT_SPAN_UNITS, HOME_COLOR } from '../config/ui-config';
import { AIRCRAFT_ART_DEFAULT, AIRCRAFT_ART_LAYOUTS, AIRCRAFT_SHADOW_BLUR_PX, AIRCRAFT_SHADOW_MARGIN_PX, FRIENDLY_AIRCRAFT_ART, aircraftArtShape, type AircraftArtShape } from '../config/aircraft-art-config';
import type { PrototypeMission } from '../config/mission-data';
import { ENEMY_PLANE_COLOR, RELIEF_PALETTES } from '../config/relief-art-config';
import { aircraftTexSize } from './art-dims';
import { reliefAircraft } from './relief-aircraft';
import { MAT } from './relief-field';
import { paintAirRelief } from './relief-texture';

/** 影の絵の鍵 */
export const aircraftShadowKey = (key: string): string => `${key}-shadow`;

/** 海に落ちる影: 形の被りを半分の細かさにしてぼかした黒（濃さは持ち主が決める）。あれば描き直す */
export function paintAircraftShadow(scene: Phaser.Scene, key: string, mask: Uint8Array, w: number, h: number): void {
  const [m, r] = [AIRCRAFT_SHADOW_MARGIN_PX, AIRCRAFT_SHADOW_BLUR_PX];
  const [sw, sh] = [(w >> 1) + m * 2, (h >> 1) + m * 2];
  const k = aircraftShadowKey(key);
  const T = (scene.textures.exists(k) ? scene.textures.get(k) : scene.textures.createCanvas(k, sw, sh)) as Phaser.Textures.CanvasTexture;
  let a = new Float32Array(sw * sh);
  for (let y = 0; y < h >> 1; y++) for (let x = 0; x < w >> 1; x++) a[(y + m) * sw + x + m] = mask[y * 2 * w + x * 2]!;
  for (const step of [1, sw, 1, sw]) {
    const b = new Float32Array(sw * sh);
    for (let i = r * step; i < b.length - r * step; i++) {
      let s = 0;
      for (let q = -r; q <= r; q++) s += a[i + q * step]!;
      b[i] = s / (2 * r + 1);
    }
    a = b;
  }
  const img = T.context.createImageData(sw, sh);
  for (let i = 0; i < a.length; i++) img.data[i * 4 + 3] = a[i]!;
  T.context.putImageData(img, 0, 0);
  T.refresh();
}

/** 敵の機の素材の表（胴と翼だけ、艦の舷と同じ深い赤に） */
const ENEMY_PALETTE = RELIEF_PALETTES.enemy.map((c, i) => (i === MAT.plane ? ENEMY_PLANE_COLOR : c));

/** key に shape の機を描く（味方＝青・敵＝赤。寸法は placeholder と同じ ceil(60·k) × ceil(48·k)） */
function paintAircraftTexture(scene: Phaser.Scene, key: string, shape: AircraftArtShape, ally: boolean): void {
  const [span, len] = [AIRCRAFT_SPAN_UNITS, AIRCRAFT_LENGTH_UNITS];
  const { w, h } = aircraftTexSize(span, len, RENDER_SCALE);
  const pal = ally ? RELIEF_PALETTES.ally : ENEMY_PALETTE;
  const model = { lay: AIRCRAFT_ART_LAYOUTS[shape], span, len };
  paintAirRelief(scene, key, w, h, 1, { lengthUnits: len, beamUnits: span }, ally ? 'ally' : 'enemyPlane', (d, rw, rh, pad) => reliefAircraft(model, pal, d, rw, rh, pad), (mask) => paintAircraftShadow(scene, key, mask, w, h));
}

/**
 * Boot の 2 行（aircraft-placeholder と同じ名前・引数）: 味方機（color が HOME_COLOR＝薄い青の系統。SBD 級）と敵機（それ以外の色＝薄い赤の系統。既定の形。
 * 任務の開始に paintMissionAircraft が描き直す）。色の値そのものは使わず、陣営の素材の色で描く（v0.4.1 の「色と key を引数に」の呼び方を保つ）
 */
export function generateAircraftTexture(scene: Phaser.Scene, key: string = TEXTURE_KEYS.aircraft, color: number = HOME_COLOR): void {
  const ally = color === HOME_COLOR;
  paintAircraftTexture(scene, key, ally ? FRIENDLY_AIRCRAFT_ART : AIRCRAFT_ART_DEFAULT, ally);
}

/** 任務の敵機の id（data で 1 種類: 夜明けの空襲 dawn_strike.aircraft_id → 水上機 enemy_aircraft.enemy_id。jp_02 の哨戒機は dawn_strike と同じ機体。無ければ null＝既定の形） */
export function missionAircraftId(mission: PrototypeMission): string | null {
  return mission.dawnStrike?.aircraft_id ?? mission.enemyAircraft?.enemyId ?? null;
}

/** 任務の世界を作る時に 1 回: 敵機の鍵の絵を、その任務の機の形で描き直す（画素を全部書き換える） */
export function paintMissionAircraft(scene: Phaser.Scene, aircraftId: string | null): void {
  paintAircraftTexture(scene, TEXTURE_KEYS.enemyAircraft, aircraftArtShape(aircraftId), false);
}
