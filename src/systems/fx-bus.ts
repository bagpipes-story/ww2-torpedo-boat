// v0.7.0 IP1b（U3「もっと派手な演出、数でも大丈夫」）: 世界の絵の火花のプール（systems/spark-fx）への口。SplashPool（着弾と砲口の火花）と fire-fx（火の粉）が呼ぶ。
// mission-effects の playExplosion と同じ作り（R12）: world-art が世界の作成時に登録し、破棄で null に（登録の無い間＝世界の作成前・破棄後は何もしない）。見た目だけ（論理に書かない）。
// v0.13.16: 海を照らす光もここから先は 1 つだけ（火花のプールの道具箱の光＝systems/light-fx。海の上の絵は systems/sea-light）。船体への命中は火（emitHullHit）・外れは水（SplashPool の飛沫＝水滴も絵の中）。
import { sfxAt, sfxGunAt } from './sfx-bus';
import type { SparkFx } from './spark-fx';

let sparks: SparkFx | null = null;
export function registerSparkFx(fx: SparkFx | null): void {
  sparks = fx;
}

/** 水しぶきの音（SplashPool の splash・bomb と暴風の叩きつけから。水滴は飛沫の絵の中）。v0.7.1 S2: 爆弾の外れは大きい水柱、ほかの外れは小さい水柱の音 */
export function emitSpray(x: number, y: number, large: boolean): void {
  sfxAt(large ? 'splash_l' : 'splash_s', x, y);
}

/** 陸への着弾（v0.13.16。土煙と土くれ。tallM は水に落ちた時の柱の高さ m。音は今までの外れの音のまま） */
export function emitEarth(x: number, y: number, tallM: number, large: boolean): void {
  sparks?.earth(x, y, tallM, !large);
  emitSpray(x, y, large);
}

/** 砲口（big＝大砲。deg は撃つ向き・calMm は口径・scale は大きさの倍＝火の玉と煙と光と火花・sx, sy は音の出る点＝省けば同じ点）。v0.7.1 S1: 機銃の発砲音、S2: 大砲の発砲音（距離の帯で近い音／遠雷） */
export function emitMuzzle(x: number, y: number, big: boolean, deg = NaN, calMm = 0, scale = 1, sx = x, sy = y): void {
  sparks?.muzzle(x, y, big, deg, calMm, scale);
  if (big) sfxGunAt(sx, sy);
  else sfxAt('mg', sx, sy);
}

/** 砲口の火だけ（v0.13.16。殴り込みの艇の機銃。音は無し） */
export function emitGunFlash(x: number, y: number, deg: number, calMm: number): void {
  sparks?.kit.muzzle(x, y, deg, calMm);
}

/** 船体への命中（v0.13.16。火の玉と火花。音は前の命中の音＝大きい水柱の音のまま） */
export function emitHullHit(x: number, y: number, calMm: number): void {
  sparks?.hullHit(x, y, calMm > 0 ? calMm : 40);
  sfxAt('splash_l', x, y);
}

/** 火災の火の粉 */
export function emitEmber(x: number, y: number): void {
  sparks?.ember(x, y);
}
