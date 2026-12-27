// v0.7.0 S3c（アートと音①：コードで描く絵。spec-v0700 §5.4・R10・R26）: 炎と煙の Phaser に依らない式。発生源の枠の選び方（決まった順・続いている枠は保つ）、
// 炎の直径とちらつき。tests/fx-art-s3c が確かめる（炎と煙の絵は assets/fire-*、煙の玉の大きさと薄れは systems/smoke-field）。
// update で使う式は out へ書くか数を返すだけ（確保しない＝CLAUDE.md §7）。
import { FLAME_ALPHA, FLAME_BEAM_SHARE, FLAME_FLICKER_S, FLAME_MAX_DIAMETER_M, FLAME_SCALE_SWING } from '../config/fx-art-config';

/**
 * 発生源の枠を割り当てる: 燃えていない発生源の枠を空け、燃えている発生源を決まった順（自艇が 0 番）で空いた枠へ。続いて燃えている発生源は同じ枠のまま（炎がちらつかない）。
 * active[i]＝発生源 i が燃えている（1）、slotOf[i]＝発生源 i の枠（−1 なし）、probeOf[s]＝枠 s の発生源（−1 空き）。どちらも書き換える。枠の数を返す
 */
export function assignFireSlots(active: Uint8Array, slotOf: Int16Array, probeOf: Int16Array): number {
  let used = 0;
  for (let s = 0; s < probeOf.length; s++) {
    const p = probeOf[s]!;
    if (p >= 0 && !active[p]) {
      probeOf[s] = -1;
      slotOf[p] = -1;
    }
  }
  for (let i = 0; i < active.length; i++) {
    if (!active[i] || slotOf[i]! >= 0) continue;
    for (let s = 0; s < probeOf.length; s++) {
      if (probeOf[s]! >= 0) continue;
      probeOf[s] = i;
      slotOf[i] = s;
      break;
    }
  }
  for (let s = 0; s < probeOf.length; s++) if (probeOf[s]! >= 0) used++;
  return used;
}

/** 炎の直径 m（船幅 × 割合、上限つき＝小艇で船体の色を覆わない） */
export function flameDiameterM(beamM: number): number {
  return Math.min(FLAME_MAX_DIAMETER_M, beamM * FLAME_BEAM_SHARE);
}

/** 炎のちらつき（実秒 t・枠ごとの位相）: out[0]＝α、out[1]＝大きさの倍率 */
export function flameFlicker(t: number, phase: number, out: Float32Array): Float32Array {
  const w = (2 * Math.PI) / FLAME_FLICKER_S;
  const s = 0.6 * Math.sin(w * t + phase) + 0.4 * Math.sin(w * 2.3 * t + phase * 1.7);
  out[0] = FLAME_ALPHA[0] + (FLAME_ALPHA[1] - FLAME_ALPHA[0]) * (0.5 + 0.5 * s);
  out[1] = 1 + FLAME_SCALE_SWING * s;
  return out;
}
