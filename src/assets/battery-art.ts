// 沿岸砲の絵（v0.13.17。立体の形は assets/relief-battery*・地面は assets/battery-ground）: 種類ごとに 4 枚。
// - 地面（溶ける縁の canvas 1 枚。夜は tint で落とす）・砲台（回らない）・砲架（回る）・砲身（回る・反動で下がる）。後の 3 枚は艦と同じ光の描画の表つき＝月・夜明け・昼・砲口の火が当たる。
// 重さ（§7）: 1 つの任務で 0.1〜0.3 秒かかる＝選択画面と出撃準備の画面の裏で、数 ms より短い切れに分けて作る（assets/mission-art。prepareBatteryArt → stepBatteryPrep）。急いで出撃した時と ?debug の直行は、残りを世界を作る所で作り切る。
// 使わない種類の絵は次の任務の準備で捨てる。
import type Phaser from 'phaser';
import { BATTERY_LOOKS, batteryLookOf, type BatteryLook } from '../config/battery-art-config';
import { RENDER_SCALE } from '../config/game-config';
import { groundTexels, paintGroundRows, type GroundCarry, type GroundMask } from './battery-ground';
import { barrelBox, mountBox, reliefBatteryBarrel, reliefBatteryBase, reliefBatteryMount } from './relief-battery';
import { cancelRelief, lateRelief, reliefReady, runRelief, stepReliefOf } from './relief-queue';
import { paintAirRelief } from './relief-texture';

const PREFIX = 'tex-shore-';
export interface BatteryKeys { readonly ground: string; readonly base: string; readonly mount: string; readonly barrel: string }
/** 地面と砲台は砲座ごと・砲架と砲身は砲の種類ごと（us_07 の 3 門は同じ砲の絵） */
export const batteryKeys = (l: BatteryLook): BatteryKeys => ({ ground: `${PREFIX}ground-${l.site}`, base: `${PREFIX}battery-${l.site}`, mount: `${PREFIX}mount-${l.kind}`, barrel: `${PREFIX}barrel-${l.kind}` });

/** 回り軸の原点 y（砲架・砲身） */
export const mountOriginY = (l: BatteryLook): number => mountBox(l).cy / mountBox(l).h;
export const barrelOriginY = (l: BatteryLook): number => barrelBox(l).cy / barrelBox(l).h;

/** 地面の絵の行の区切り（1 仕事の行の数） */
const GROUND_ROWS = 3;

/** l の 4 枚を頼む（ある物は作らない）。仕事は relief-queue の列へ */
function orderArt(scene: Phaser.Scene, l: BatteryLook): BatteryKeys {
  const K = batteryKeys(l);
  const k = RENDER_SCALE;
  const { textures } = scene;
  let mask: GroundMask | null = null;
  const S = l.artUnits;
  const none = (): void => undefined;
  if (!textures.exists(K.base)) {
    const n = Math.ceil(S * k);
    paintAirRelief(scene, K.base, n, n, 1, { lengthUnits: S, beamUnits: S }, 'land', (d, w, h, pad) => reliefBatteryBase(l, d, w, h, pad), (px) => {
      mask = { n, px };
    }, l.fine);
  }
  if (!textures.exists(K.ground)) {
    const n = groundTexels(l);
    const T = textures.createCanvas(K.ground, n, n)!;
    const ctx = T.context;
    const img = ctx.createImageData(n, n);
    const steps: (() => void)[] = [], carry: GroundCarry = { y: -1, h: null };
    for (let y = 0; y < n; y += GROUND_ROWS) steps.push(() => paintGroundRows(l, img.data, y, Math.min(n, y + GROUND_ROWS), mask, carry));
    steps.push(() => {
      ctx.putImageData(img, 0, 0);
      T.refresh();
    });
    runRelief(K.ground, steps);
  }
  const m = mountBox(l);
  const b = barrelBox(l);
  if (!textures.exists(K.mount)) paintAirRelief(scene, K.mount, Math.ceil(m.w * k), Math.ceil(m.h * k), 1, { lengthUnits: m.h, beamUnits: m.w }, 'shoreGun', (d, w, h, pad) => reliefBatteryMount(l, d, w, h, pad), none);
  if (!textures.exists(K.barrel)) paintAirRelief(scene, K.barrel, Math.ceil(b.w * k), Math.ceil(b.h * k), 1, { lengthUnits: b.h, beamUnits: b.w }, 'shoreGun', (d, w, h, pad) => reliefBatteryBarrel(l, d, w, h, pad), none);
  return K;
}

/** 世界を作る所: 4 枚を必ず用意する。返り値は絵の鍵 */
export function ensureBatteryArt(scene: Phaser.Scene, l: BatteryLook): BatteryKeys {
  const K = orderArt(scene, l);
  for (const key of [K.base, K.ground, K.mount, K.barrel]) while (!stepReliefOf(key)) { /* 積み残しを続けて */ }
  return K;
}

/** 出撃準備の画面で: 今夜の砲（gunIds。砲台の無い任務は空）の絵を仕事に積み、ほかの種類の絵を捨てる */
export function prepareBatteryArt(scene: Phaser.Scene, gunIds: readonly string[]): void {
  pending = [];
  const keep = new Set<string>();
  gunIds.forEach((id, i) => {
    const l = batteryLookOf(id, i);
    lateRelief(() => {
      const K = orderArt(scene, l);
      pending.push(K.base, K.ground, K.mount, K.barrel); // 地面は砲台の形の影を読むので、砲台が先
    });
    for (const k of Object.values(batteryKeys(l))) keep.add(k);
  });
  pending = pending.filter((k, i) => pending.indexOf(k) === i && !reliefReady(k));
  for (const l of Object.values(BATTERY_LOOKS)) for (const k of Object.values(batteryKeys(l))) if (!keep.has(k) && scene.textures.exists(k)) dropArt(scene, k);
}
let pending: string[] = [];
function dropArt(scene: Phaser.Scene, key: string): void {
  cancelRelief(key);
  const lit = (scene.textures.get(key).customData as { lit?: { src: { drop(): void }; far: { drop(): void } } }).lit;
  lit?.src.drop();
  lit?.far.drop();
  scene.textures.remove(key);
}

/** 1 切れ進める（1 切れは数 ms より短い。呼ぶのは assets/mission-art）。仕事が無ければ false */
export function stepBatteryPrep(): boolean {
  const key = pending[0];
  if (key === undefined) return false;
  if (stepReliefOf(key)) pending.shift();
  return true;
}
