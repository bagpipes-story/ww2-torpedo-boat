// v0.7.0 S1（アートと音①：コードで描く絵。spec-v0700 §4.1）: 自艇・僚艇・隼艇の絵（boatTextureKey の 5 枚: Elco 80・Elco 77・T-38・T-14・H-38）。S2a で敵の米PT（同じ形を敵の色で）も。
// placeholders の generatePlayerBoatTexture と同じ名前・引数・鍵・寸法（art-dims の式。D1）で、Boot の呼び出しの行は変えない（R14）。
// 真上から見た絵・艇首が上。無彩色に近い灰で描き、僚艇・隼艇の ESCORT_TINT・jp_03 の EVAC_HIDDEN_TINT の掛け算で薄い青・暗い灰になる。被害・沈没の絵は作らない（§3.6）。
// v0.7.0 IP3（実機 3 回目の U10「自機（魚雷艇）と大発も視覚的なクオリティを上げてください」）: 細部（config/boat-paint-config。
//   喫水の縁・舷の帯・甲板の陰影と板の筋・船室の風防と操舵の窪み・発射管や魚雷・銃座と砲身・煙幕の発生機・高い物の陰・艇首の光）。画素は 2 倍の密度（ship-art-config の
//   ART_TEX_DENSITY）。鍵・論理の寸法（hullTexSize）・原点（中央）は同じ。
// v0.13.15: 立体の絵（assets/relief-boat → 光の表と焼いた 1 枚 assets/relief-texture）。自艇は白と灰（彩度 ≤ 0.12＝tint が今までどおり効く）。
import type Phaser from 'phaser';
import { TEXTURE_KEYS, boatTextureKey } from '../config/game-config';
import { BOAT_ART_DEFAULT_KIND, BOAT_ART_KIND_BY_ID, BOAT_ART_LAYOUTS, type BoatArtKind } from '../config/boat-art-config';
import { BOAT_PAINT_DETAILS } from '../config/boat-paint-config';
import { SBOAT_TEXTURE_KEY } from '../config/pt-look-data';
import { RELIEF_PALETTES, type FactionId } from '../config/relief-art-config';
import type { BoatTextureSpec } from './art-dims';
import { reliefBoat } from './relief-boat';
import { paintRelief } from './relief-texture';

/** 鍵（boatTextureKey(id)）→ 形の種類。表に無い艇は既定 */
export function boatArtKindForKey(key: string): BoatArtKind {
  for (const id of Object.keys(BOAT_ART_KIND_BY_ID)) if (boatTextureKey(id) === key) return BOAT_ART_KIND_BY_ID[id]!;
  return BOAT_ART_DEFAULT_KIND;
}

/** 形の種類 kind を陣営の色で key に（論理の寸法は placeholder と同じ ceil(B·k) × ceil(L·k)・画素は密度の倍） */
function paintBoatKind(scene: Phaser.Scene, key: string, spec: BoatTextureSpec, kind: BoatArtKind, faction: FactionId): void {
  paintRelief(scene, key, spec, faction, (d, w, h, pad) => reliefBoat(BOAT_ART_LAYOUTS[kind], BOAT_PAINT_DETAILS[kind], spec.lengthUnits, spec.beamUnits, RELIEF_PALETTES[faction], d, w, h, pad));
}

/** 自艇・僚艇・隼艇: 艇首を上にした絵。原点はテクスチャ中央。key は艇ごと（boatTextureKey。v0.6.0） */
export function generatePlayerBoatTexture(scene: Phaser.Scene, spec: BoatTextureSpec, key: string): void {
  paintBoatKind(scene, key, spec, boatArtKindForKey(key), 'own');
}

/** 敵の米PT（S2a。tex-pt-boat。jp_01・jp_04・jp_05）: Elco 80 と同じ形を敵の色で（形は自艇と同じ＝史実。色で敵。去れば PT_RETIRED_TINT の掛け算で灰）。pt-placeholder の generatePtBoatTexture が呼ぶ */
export function paintPtBoatTexture(scene: Phaser.Scene, spec: BoatTextureSpec): void {
  paintBoatKind(scene, TEXTURE_KEYS.ptBoat, spec, 'elco80', 'enemy');
}

/** 敵の S ボート（v0.8.5 S2。tex-sboat。us_07）: S-100 級の形を敵の色で（寸法は de_s100 × sprite_scale。Boot が us_elco80 でない PT の隊の最初の任務から 1 回。去れば PT_RETIRED_TINT の掛け算で灰） */
export function paintSboatTexture(scene: Phaser.Scene, spec: BoatTextureSpec): void {
  paintBoatKind(scene, SBOAT_TEXTURE_KEY, spec, 'sboat', 'enemy');
}
