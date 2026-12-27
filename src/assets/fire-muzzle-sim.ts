// 砲口のコマ送り（v0.13.16。Phaser に依らない）。原点（砲口）は横 MUZZLE_ORIGIN_X・縦の中央、砲身の向きが絵の右。
// 大砲は 3 つの部分: 細く長い噴き出し・左右 35° の短い舌・前で弾ける不揃いな火の玉（1 枚の葉の形では切り抜きに見えた）。0.07 秒で一番大きい。火は外の玉から順に消えて芯へ縮む＝終わりまで黄色い芯が残り、0.2 秒で消える
// （全部の玉が一緒に冷えると、0.15 秒から一色の橙の「もみじの葉」に見えた）。
// 冷えた玉は薄くなって縁からちぎれ、海が透ける（前は固い灰色の塊が 2 秒残って「岩」に見えた）。後に残るのは流れる煙（systems/smoke-field）だけ。
// 星形の光芒は描かない（ユーザーの言葉「照明弾の星がストロボ的な白色すぎて少し眩しく感じます」）。
import { MG_AT_S, MG_H, MG_W, MUZZLE_AT_S, MUZZLE_H, MUZZLE_ORIGIN_X, MUZZLE_W } from '../config/fire-art-config';
import { SeededRng } from '../core/rng';
import { BillowCanvas, PUFF_STRIDE, P_DENS, P_ERODE, P_HEAT, P_R, P_ROT, P_U, P_V, P_X, P_Y, P_Z, frameMidS, billowAge, type BillowLook } from './fire-billow';

const LOOK: BillowLook = { smoke: [74, 78, 88], ambient: 0.36, key: 0.5, bump: 1, grain: 1.05, opacity: 1.1, crack: -0.12, relief: 0.3, bleed: 1.7, glow: 0.28, halo: 0.45 };
/** 火が消えた後（しわを浅く） */
const LOOK_COOL: BillowLook = { ...LOOK, bump: 0.7, relief: 0.14, opacity: 2.1 };
const LOOK_MG: BillowLook = { ...LOOK, bump: 0.6, grain: 1.2, crack: 0, glow: 0.15, halo: 0.6 };

const mix = (a: number, b: number, t: number): number => a + (b - a) * Math.min(1, Math.max(0, t));

/** 玉が燃えている秒（芯 → 外の端）・消える時に冷える速さ（秒）・煙の薄い濃さへ落ちるまでの秒 */
const BURN_S: readonly [number, number] = [0.215, 0.07];
const DIE_S = 0.013;
const THIN_S = 0.07;

/** 玉の熱・濃さ・削れ（out へ）: 燃えている間は黄色のまま（わずかに冷える）、die を過ぎると 2 コマほどで赤を通って薄い煙に */
function burnInto(out: Float32Array, t: number, die: number, hot: number): void {
  const q = t / die;
  const late = Math.max(0, t - die);
  out[0] = hot * (1 - 0.25 * Math.min(1, q)) * Math.exp(-late / DIE_S);
  const k = Math.min(1, late / THIN_S);
  out[1] = 0.95 * (1 - 0.7 * k);
  out[2] = 0.32 * k + 0.6 * Math.min(1, late / 0.8);
}

export function* simulateMuzzle(seed: number, draw: (f: number, px: Uint8ClampedArray) => void): Generator<void> {
  const rng = new SeededRng(seed);
  const W = MUZZLE_W;
  const H = MUZZLE_H;
  const cv = new BillowCanvas(W, H);
  const NJ = 34;
  const NL = 26;
  const NB = 60;
  const n = NJ + NL + NB;
  const x1 = new Float32Array(n); // 着く点（砲口から）
  const y1 = new Float32Array(n);
  const r0 = new Float32Array(n);
  /** 芯から外への割合（0〜1）＝消える順 */
  const far = new Float32Array(n);
  const hot = new Float32Array(n);
  const spin = new Float32Array(n);
  const late = new Float32Array(n);
  const lift = new Float32Array(n);
  const puffs = new Float32Array(n * PUFF_STRIDE);
  const L = W * (1 - MUZZLE_ORIGIN_X) * 0.95;
  // 火の玉の突き出し（方位の偏り。前へ寄せる）
  const jets = 5;
  const ja = new Float32Array(jets);
  const jl = new Float32Array(jets);
  for (let j = 0; j < jets; j++) {
    ja[j] = (j / jets) * Math.PI * 2 + rng.nextRange(-0.5, 0.5);
    jl[j] = rng.nextRange(0.75, 1.3) * (1 + 0.25 * Math.cos(ja[j]!));
  }
  const bx = L * rng.nextRange(0.5, 0.6);
  const by = H * rng.nextRange(-0.05, 0.05);
  const bR = W * rng.nextRange(0.165, 0.2);
  for (let i = 0; i < n; i++) {
    if (i < NJ) {
      const u = (i + rng.next()) / NJ;
      const a = rng.nextRange(-0.05, 0.05);
      const d = L * (0.02 + 0.93 * Math.pow(u, 0.95));
      x1[i] = Math.cos(a) * d;
      y1[i] = Math.sin(a) * d;
      r0[i] = H * (0.03 + 0.085 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88)), 0.8)) * rng.nextRange(0.75, 1.2);
      far[i] = 0.25 + 0.75 * Math.abs(u - 0.5) * 2 + rng.nextRange(-0.12, 0.12);
      hot[i] = 1.12;
    } else if (i < NJ + NL) {
      const side = i % 2 === 0 ? 1 : -1;
      const u = Math.floor((i - NJ) / 2) / (NL / 2 - 1);
      const a = side * ((35 * Math.PI) / 180) + rng.nextRange(-0.1, 0.1);
      const d = L * (0.05 + (side > 0 ? 0.46 : 0.4) * u);
      x1[i] = Math.cos(a) * d;
      y1[i] = Math.sin(a) * d;
      r0[i] = H * (0.075 * (1 - u) + 0.028) * rng.nextRange(0.8, 1.2);
      far[i] = 0.7 + 0.3 * u + rng.nextRange(-0.1, 0.1);
      hot[i] = 1.12;
    } else {
      const j = i % jets;
      const core = i - NJ - NL < NB * 0.5;
      const a = core ? rng.nextRange(0, Math.PI * 2) : ja[j]! + rng.nextRange(-0.32, 0.32);
      const u = core ? Math.sqrt(rng.next()) * 0.62 : rng.nextRange(0.45, 1) * jl[j]!;
      x1[i] = bx + Math.cos(a) * bR * u;
      y1[i] = by + Math.sin(a) * bR * u;
      r0[i] = H * (0.115 - 0.055 * Math.min(1, u)) * rng.nextRange(0.7, 1.25);
      far[i] = Math.min(1, u) * 0.95 + rng.nextRange(-0.14, 0.14);
      hot[i] = 1.12 - 0.14 * Math.min(1, u);
      late[i] = rng.nextRange(0, 0.018);
    }
    spin[i] = rng.nextRange(-1.5, 1.5);
    lift[i] = rng.nextRange(-0.04, 0.04) * H;
    puffs[i * PUFF_STRIDE + P_U] = rng.nextRange(0, 256);
    puffs[i * PUFF_STRIDE + P_V] = rng.nextRange(0, 256);
  }
  const age = billowAge();
  const out = new Float32Array(3);
  const N = MUZZLE_AT_S.length - 1;
  for (let f = 0; f < N; f++) {
    const t = frameMidS(MUZZLE_AT_S, f);
    age.soft = 1 + 1.8 * Math.min(1, t * 2.4);
    age.smooth = t < 0.09 ? 0 : t < 0.13 ? 1 : t < 0.2 ? 3 : 6;
    age.opacity = t < 0.09 ? 1 : mix(1, 0.62, (t - 0.09) / 0.12); // 縁がにじむ
    age.veil = t < 0.25 ? 1 : t < 0.42 ? mix(1, 0.55, (t - 0.25) / 0.17) : mix(0.55, 0, (t - 0.42) / 0.7);
    age.swirl = 3.5 + 8.5 * (1 - Math.exp(-4 * t));
    age.fine = 2.4;
    age.cx = W * MUZZLE_ORIGIN_X;
    age.cy = H / 2;
    age.spread = 0.55 + 0.45 * (1 - Math.exp(-30 * t)) + 0.3 * t;
    age.flow = seed * 37 + t * 9;
    for (let i = 0; i < n; i++) {
      const o = i * PUFF_STRIDE;
      const ti = Math.max(0, t - late[i]!);
      const go = 0.3 + 0.7 * (1 - Math.exp(-42 * ti));
      const slow = 1 + 0.22 * ti; // 着いた後もゆっくり前へ広がる
      burnInto(out, ti, mix(BURN_S[0], BURN_S[1], far[i]!), hot[i]!);
      const r = r0[i]! * (0.55 + 0.5 * (1 - Math.exp(-34 * ti))) * (1 + 0.5 * Math.min(1, ti));
      const reachX = W - 2 - r * 1.3;
      const roomY = H * 0.485 - r * 1.3; // 枠の縁に掛からない
      puffs[o + P_X] = Math.min(reachX, W * MUZZLE_ORIGIN_X + x1[i]! * go * slow);
      puffs[o + P_Y] = H / 2 + Math.max(-roomY, Math.min(roomY, y1[i]! * go * (1 + 0.35 * ti)));
      puffs[o + P_R] = r;
      puffs[o + P_Z] = lift[i]! + (i < NJ ? H * 0.05 : 0);
      puffs[o + P_HEAT] = out[0]!;
      puffs[o + P_DENS] = out[1]!;
      puffs[o + P_ERODE] = out[2]!;
      puffs[o + P_ROT] = spin[i]! * t;
    }
    draw(f, cv.render(puffs, n, t < 0.2 ? LOOK : LOOK_COOL, age));
    yield;
  }
}

/** 機銃の砲口: 短く締まった閃光（煙は残さない）。根元の明るい玉から先の細る舌が 1 本、左右に小さな噴き出し。前は長い舌がゆらめいて、艇が燃えているように見えた */
export function* simulateMg(seed: number, draw: (f: number, px: Uint8ClampedArray) => void): Generator<void> {
  const rng = new SeededRng(seed);
  const cv = new BillowCanvas(MG_W, MG_H);
  const n = 40;
  const x1 = new Float32Array(n);
  const y1 = new Float32Array(n);
  const r0 = new Float32Array(n);
  const cool = new Float32Array(n);
  const puffs = new Float32Array(n * PUFF_STRIDE);
  const L = MG_W * (1 - MUZZLE_ORIGIN_X) * 0.9;
  const long = rng.nextRange(0.8, 1);
  for (let i = 0; i < n; i++) {
    const kind = i < 20 ? 0 : i < 28 ? 1 : 2; // 前の舌・横の噴き出し・根元の玉
    const u = kind === 0 ? (i + rng.next()) / 20 : kind === 1 ? Math.floor((i - 20) / 2) / 3 : rng.next();
    const a = kind === 1 ? (i % 2 === 0 ? 1 : -1) * rng.nextRange(0.85, 1.05) : rng.nextRange(-0.03, 0.03);
    const d = kind === 0 ? L * long * (0.04 + 0.9 * u) : kind === 1 ? L * (0.05 + 0.17 * u) : L * rng.nextRange(0.12, 0.34);
    x1[i] = Math.cos(a) * d;
    y1[i] = Math.sin(a) * d + (kind === 2 ? rng.nextRange(-0.1, 0.1) * MG_H : 0);
    r0[i] = MG_H * (kind === 0 ? 0.03 + 0.15 * Math.pow(Math.max(0, 1 - u), 0.8) * Math.min(1, 0.45 + u * 3) : kind === 1 ? 0.085 - 0.045 * u : 0.17) * rng.nextRange(0.85, 1.12);
    cool[i] = kind === 1 ? rng.nextRange(1.4, 2) : kind === 0 ? 0.75 + u * 0.9 : rng.nextRange(0.7, 1);
    puffs[i * PUFF_STRIDE + P_U] = rng.nextRange(0, 256);
    puffs[i * PUFF_STRIDE + P_V] = rng.nextRange(0, 256);
  }
  const age = billowAge();
  const N = MG_AT_S.length - 1;
  for (let f = 0; f < N; f++) {
    const t = frameMidS(MG_AT_S, f);
    const go = 0.7 + 0.3 * Math.min(1, t / 0.02);
    const k = Math.max(0, (t - 0.03) / 0.055);
    for (let i = 0; i < n; i++) {
      const o = i * PUFF_STRIDE;
      puffs[o + P_X] = MG_W * MUZZLE_ORIGIN_X + x1[i]! * go * (1 + 0.06 * k);
      puffs[o + P_Y] = MG_H / 2 + y1[i]! * go;
      puffs[o + P_R] = r0[i]! * (0.8 + 0.2 * Math.min(1, t / 0.02)) * (1 - 0.4 * k);
      puffs[o + P_Z] = 0;
      puffs[o + P_HEAT] = 1.25 * Math.exp(-cool[i]! * t * 8);
      puffs[o + P_DENS] = 1 - 0.55 * k;
      puffs[o + P_ERODE] = 0.35 * k;
      puffs[o + P_ROT] = 0;
    }
    age.veil = 1 - 0.55 * k;
    age.swirl = 1.1 + 1.6 * k;
    age.fine = 2.2;
    age.flow = seed * 37;
    draw(f, cv.render(puffs, n, LOOK_MG, age));
    yield;
  }
}
