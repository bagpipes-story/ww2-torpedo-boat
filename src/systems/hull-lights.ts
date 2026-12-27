// 船体を照らす光を毎フレーム 1 か所で集める（絵だけ）: 火は systems/light-fx の枠、探照灯と照明弾は systems/sea-light の灯りの束＝海の上の光と同じ物を、同じ場所・同じ広さ・同じ明るさで船体の絵（systems/ship-light-pipeline）へ渡す。
// 世界の絵の持ち主（world-art・raid-art）が、ほかの演出が全部このフレームの位置になった後に 1 回だけ呼ぶ。船体の絵が光を受けられない時（Canvas・?debug&noshiplight・自動の切り下げ）は、LightFx の重ねる玉が代わりに船体を照らす。
// §7: 確保しない（配列を読んで shipLightOffer へ渡すだけ）。乱数なし。
import type Phaser from 'phaser';
import { HULL_LAMPS, SHIP_COOL_IDLE, SHIP_FLARE_LIGHT, SHIP_SEARCH_LIGHT } from '../config/ship-light-config';
import { hullsOf } from './hull-near';
import type { HullWater } from './hull-water';
import type { LightFx } from './light-fx';
import type { LightSlots } from './light-slots';
import { litSourcesOf } from './sea-light';
import { beamCut, type LitBeam, type LitPool } from './sea-light-probe';
import { hullsLit, shipDay, shipLightOffer, shipLightsBegin, shipLightsEnd } from './ship-lights';

const DEG = Math.PI / 180;

/** 火の枠 → 橙の光（種類ごとの高さ・届く距離・冷める色。水の中の光は船体を照らさない） */
function offerFires(L: LightSlots): void {
  for (let i = 0; i < L.n; i++) {
    const now = L.now[i]!;
    const lamp = HULL_LAMPS[L.kind[i]!];
    if (now <= 0.004 || !lamp) continue;
    const u = L.u[i]!;
    const f = now * lamp.gain;
    const c = lamp.c0;
    const d = lamp.c1;
    shipLightOffer(true, 1, i, L.hx[i]!, L.hy[i]!, lamp.z, Math.max(lamp.minM, L.r[i]! * lamp.reach), (c[0] + (d[0] - c[0]) * u) * f, (c[1] + (d[1] - c[1]) * u) * f, (c[2] + (d[2] - c[2]) * u) * f);
  }
}

/** 筋の中の船体の数（近い縁ほど弱く数える＝筋が振れても滑らかに変わる） */
function beamLoad(b: LitBeam, hulls: readonly HullWater[], sin: number, cos: number): number {
  const o = b.img;
  const tan = o.displayWidth / 2 / o.displayHeight;
  let n = SHIP_COOL_IDLE;
  for (let i = 0; i < hulls.length; i++) {
    const h = hulls[i]!;
    if (h.alpha <= 0) continue;
    const dx = h.x - o.x;
    const dy = h.y - o.y;
    const f = dx * sin - dy * cos;
    if (f <= SHIP_SEARCH_LIGHT.minM || f >= o.displayHeight) continue;
    const q = Math.abs(dx * cos + dy * sin) / (f * tan + h.len * 0.5);
    if (q < 1) n += Math.min(1, (1 - q) * 3);
  }
  return n;
}

function offerBeam(b: LitBeam, hulls: readonly HullWater[], day: number): void {
  const o = b.img;
  if (!o.visible) return;
  const k = Math.min(1, o.alpha / b.base);
  if (k <= 0) return;
  const a = o.angle * DEG;
  const sin = Math.sin(a);
  const cos = Math.cos(a);
  const c = SHIP_SEARCH_LIGHT.color;
  const f = SHIP_SEARCH_LIGHT.gain * k * k * day; // 煙幕で遮られた薄い筋は、船体をほとんど照らさない
  const range = o.displayHeight * beamCut(o);
  shipLightOffer(false, beamLoad(b, hulls, sin, cos), -1, o.x, o.y, SHIP_SEARCH_LIGHT.z, range, c[0] * f, c[1] * f, c[2] * f, Math.cos(Math.atan(o.displayWidth / 2 / o.displayHeight)), sin, -cos, SHIP_SEARCH_LIGHT.minM);
}

function offerPool(p: LitPool, hulls: readonly HullWater[], day: number): void {
  const o = p.img;
  if (!o.visible) return;
  const R = p.softM > 0 ? p.softM : o.displayWidth / 2;
  const f = SHIP_FLARE_LIGHT.gain * Math.min(1, o.alpha / p.base) * (p.share < 0 ? 1 : p.share) * day; // −1＝ともったばかり（重なりは次に描く時に決まる）
  if (f <= 0) return;
  let n = SHIP_COOL_IDLE;
  for (let i = 0; i < hulls.length; i++) {
    const h = hulls[i]!;
    const dx = h.x - o.x;
    const dy = h.y - o.y;
    const d = h.alpha > 0 ? Math.sqrt(dx * dx + dy * dy) / R : 1;
    if (d < 1) n += Math.min(1, (1 - d) * 2.5);
  }
  const c = SHIP_FLARE_LIGHT.color;
  const t = o.tintTopLeft;
  // 灯りの色を半分だけ（金の誘導の光・青い星弾が船体にも分かる）
  shipLightOffer(false, n, -1, o.x, o.y, SHIP_FLARE_LIGHT.z, R, c[0] * f * (0.5 + ((t >> 16) & 255) / 510), c[1] * f * (0.5 + ((t >> 8) & 255) / 510), c[2] * f * (0.5 + (t & 255) / 510));
}

/** このフレームの光を船体へ（fires は火の道具箱の光。重ねる玉の濃さもここで決まる） */
export function lightHulls(scene: Phaser.Scene, fires: LightFx, realDt: number): void {
  const v = scene.cameras.main.worldView;
  shipLightsBegin(v.centerX, v.centerY, Math.sqrt(v.width * v.width + v.height * v.height) / 2);
  const lit = hullsLit();
  if (lit) {
    offerFires(fires);
    const src = litSourcesOf(scene);
    const day = 1 - 0.7 * shipDay.t; // 昼の海では灯りも弱く見える
    if (src) {
      const hulls = hullsOf(scene);
      for (let i = 0; i < src.beams.length; i++) offerBeam(src.beams[i]!, hulls, day);
      for (let i = 0; i < src.pools.length; i++) offerPool(src.pools[i]!, hulls, day);
    }
  }
  shipLightsEnd(realDt);
  fires.drawHulls(lit);
}
