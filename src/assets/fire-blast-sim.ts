// 爆発のコマ送り（v0.13.16。Phaser に依らない）: 中心から弾けた玉が空気の抵抗で止まり、渦で崩れ、0.4〜0.7 秒で火が消えて薄い煙になり、縁からちぎれて消える。コマの時刻は初めほど細かい（BLAST_AT_S）。
// 冷えた玉は薄くなって海と甲板が透ける（前は茶色の固い玉が 2 秒残った）。後に残る黒煙は流れる煙（systems/smoke-field）が受け持つ。
import { BLAST_AT_S, BLAST_PX } from '../config/fire-art-config';
import { SeededRng } from '../core/rng';
import { BillowCanvas, PUFF_STRIDE, P_DENS, P_ERODE, P_HEAT, P_R, P_ROT, P_U, P_V, P_X, P_Y, P_Z, coolingInto, frameMidS, billowAge, type BillowLook } from './fire-billow';

const LOOK: BillowLook = { smoke: [72, 71, 78], ambient: 0.34, key: 0.62, bump: 0.95, grain: 1.1, opacity: 1.7, crack: -0.15, relief: 0.34, bleed: 1.6, glow: 0.22, halo: 0.5 };
/** 火が消えた後（しわを浅く・縁を柔らかく） */
const LOOK_COOL: BillowLook = { ...LOOK, bump: 0.8, relief: 0.2, crack: -0.1, opacity: 2.4 };

/** 爆発 1 つを全部のコマ描く（draw(コマ, 画素)） */
export function* simulateBlast(seed: number, draw: (f: number, px: Uint8ClampedArray) => void): Generator<void> {
  const rng = new SeededRng(seed);
  const S = BLAST_PX;
  const cv = new BillowCanvas(S, S);
  const n = 150;
  const dirX = new Float32Array(n);
  const dirY = new Float32Array(n);
  const reach = new Float32Array(n);
  const r0 = new Float32Array(n);
  const cool = new Float32Array(n);
  const heat0 = new Float32Array(n);
  const spin = new Float32Array(n);
  const swirl = new Float32Array(n);
  const late = new Float32Array(n);
  const lift = new Float32Array(n);
  const puffs = new Float32Array(n * PUFF_STRIDE);
  // 4〜5 本の噴き出し（方位の偏り）＝丸い玉でなく、突き出た所のある塊
  const jets = 5;
  const jetA = new Float32Array(jets);
  const jetL = new Float32Array(jets);
  for (let j = 0; j < jets; j++) {
    jetA[j] = (j / jets) * Math.PI * 2 + rng.nextRange(-0.5, 0.5);
    jetL[j] = rng.nextRange(0.7, 1.32);
  }
  for (let i = 0; i < n; i++) {
    const core = i < n * 0.45;
    const j = i % jets;
    const a = core ? rng.nextRange(0, Math.PI * 2) : jetA[j]! + rng.nextRange(-0.3, 0.3);
    const u = core ? Math.sqrt(rng.next()) * 0.64 : rng.nextRange(0.45, 1) * jetL[j]!;
    dirX[i] = Math.sin(a);
    dirY[i] = -Math.cos(a);
    reach[i] = S * 0.31 * u * rng.nextRange(0.85, 1.1);
    r0[i] = S * (0.112 - 0.058 * Math.min(1, u)) * rng.nextRange(0.6, 1.35);
    cool[i] = rng.nextRange(0.3, 0.95) + u * 1.1; // 外側ほど早く冷える＝芯に黄色が残り、縁から煤になる（どの玉も同じだと一色の橙の切り抜きに見えた）
    heat0[i] = 1.12 - 0.14 * Math.min(1, u);
    spin[i] = rng.nextRange(-1.2, 1.2);
    swirl[i] = rng.nextRange(-0.8, 0.8);
    lift[i] = rng.nextRange(-0.03, 0.03) * S;
    late[i] = rng.nextRange(0, 0.05) * (1 + u);
    puffs[i * PUFF_STRIDE + P_U] = rng.nextRange(0, 256);
    puffs[i * PUFF_STRIDE + P_V] = rng.nextRange(0, 256);
  }
  const age = billowAge();
  const out = new Float32Array(3);
  for (let f = 0; f + 1 < BLAST_AT_S.length; f++) {
    const t = frameMidS(BLAST_AT_S, f);
    age.soft = 1 + 1.6 * Math.min(1, t * 1.2);
    age.smooth = t < 0.25 ? 0 : t < 0.35 ? 1 : t < 0.5 ? 2 : t < 0.7 ? 4 : 6;
    age.veil = t < 0.62 ? 1 : Math.pow(Math.max(0, 1 - (t - 0.62) / 1.05), 1.4);
    age.swirl = 0.8 + 7.7 * (1 - Math.exp(-4 * t)); // 小さい初めのコマは渦を弱く＝棘が出ない（小さく描くと星の形に見えた）
    age.fine = 2.1;
    age.cx = S / 2;
    age.cy = S / 2;
    age.spread = 0.35 + 0.65 * (1 - Math.exp(-11 * t)) + 0.25 * t;
    age.flow = seed * 41 + t * 7;
    for (let i = 0; i < n; i++) {
      const o = i * PUFF_STRIDE;
      const ti = Math.max(0, t - late[i]!);
      const go = 0.2 + 0.8 * (1 - Math.exp(-11 * ti)); // 初めのコマからもう見える大きさ（点から膨らむと弱く見えた）
      const sw = swirl[i]! * ti * 0.5;
      const cs = Math.cos(sw);
      const sn = Math.sin(sw);
      const px = dirX[i]! * cs - dirY[i]! * sn;
      const py = dirX[i]! * sn + dirY[i]! * cs;
      const d = reach[i]! * go * (1 + 0.22 * ti);
      coolingInto(out, ti, cool[i]!, heat0[i]!, 0.95, 1.5, 1.6);
      puffs[o + P_X] = S / 2 + px * d;
      puffs[o + P_Y] = S / 2 + S * 0.03 + py * d * 0.94 - S * 0.06 * ti; // 熱い煙はゆっくり画面の上へ（水柱と同じ見せ方）
      puffs[o + P_R] = r0[i]! * (0.5 + 0.5 * (1 - Math.exp(-11 * ti))) * (1 + 0.36 * ti);
      puffs[o + P_Z] = (1 - d / (S * 0.36)) * S * 0.07 + lift[i]!;
      puffs[o + P_HEAT] = out[0]!;
      puffs[o + P_DENS] = out[1]!;
      puffs[o + P_ERODE] = out[2]!;
      puffs[o + P_ROT] = spin[i]! * ti;
    }
    const look = t < 0.4 ? LOOK : LOOK_COOL;
    cv.splat(puffs, n, look);
    yield; // 1 コマを 2 フレームに分ける（絵が大きいので）
    draw(f, cv.finish(look, age));
    yield;
  }
}
