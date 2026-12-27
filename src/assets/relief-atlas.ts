// 艦 1 隻の光の材料の 1 枚の表（RGBA）の並びと、その縮小の段（1/2・1/4・1/8）を作る。Phaser に依らない。
// 段は自分で持つ（GPU の mipmap を使わない）: 2 の冪に切り上げて絵の量を増やさない・影の頁を方位ごとに飛んで読んでも縮小の段を GPU が取り違えない・引いた画面で粒もちらつきも出ない。
// 1 つの段の中身（大きさは段 L で 1/2^L）: A 地の色と縁までの距離 | B 法線・つや・灯 | S 影の地図 16 方位（assets/relief-shadow。半分の細かさ × 4 頁 × RGBA）。
// 段 0 は左から A・B・S（幅 3 rw）。段 1〜3 は右の rw × rh に入れ子で収まる: 上に A・B、下の左に S、下の右に次の段＝全体で 4 rw × rh。
export const RELIEF_LEVELS = 4;
/** 頁の寸法はこの倍数（一番小さい段の影の頁まで画素の境が揃う） */
export const RELIEF_ALIGN = 16;

export interface ReliefAtlas {
  readonly data: Uint8Array;
  readonly w: number;
  readonly h: number;
  /** 頁 1 枚の幅と高さ・船体の枠の外の余白（どれも段 0 の画素）・1 単位の画素・縁までの距離の目盛りの端（単位） */
  readonly rw: number;
  readonly rh: number;
  readonly pad: number;
  readonly d: number;
  readonly reach: number;
}

/** 段 L の A・B・S の左上（段 0 の画素で数えた表の中の位置）。式は ship-light-shader の頂点の側と同じ */
export function levelOrigins(rw: number, rh: number, L: number): readonly [number, number, number, number, number, number] {
  if (L === 0) return [0, 0, rw, 0, rw * 2, 0];
  const s = 1 / 2 ** L;
  const x = rw * 3 + rw * (1 - 2 * s);
  const y = rh * (1 - 2 * s);
  return [x, y, x + rw * s, y, x, y + rh * s];
}

/** 段 0 の A・B・S から段 1〜3 を作る */
export function buildLevels(A: ReliefAtlas): void {
  const { data, w, rw, rh } = A;
  for (let L = 1; L < RELIEF_LEVELS; L++) {
    const p = levelOrigins(rw, rh, L - 1);
    const q = levelOrigins(rw, rh, L);
    const cw = rw >> L;
    const ch = rh >> L;
    // A・B: 船体の被りの重みで平均する（水の側の色と法線が縁へにじまない）。距離はそのままの平均
    for (let j = 0; j < ch; j++) {
      let s = ((p[1] + j * 2) * w + p[0]) * 4;
      let t = ((p[3] + j * 2) * w + p[2]) * 4;
      let o = ((q[1] + j) * w + q[0]) * 4;
      let r = ((q[3] + j) * w + q[2]) * 4;
      const down = w * 4;
      for (let i = 0; i < cw; i++, s += 8, t += 8, o += 4, r += 4) {
        const e0 = data[s + 3]!;
        const e1 = data[s + 7]!;
        const e2 = data[s + down + 3]!;
        const e3 = data[s + down + 7]!;
        data[o + 3] = (e0 + e1 + e2 + e3 + 2) >> 2;
        const w0 = e0 > 127 ? 16 : 1;
        const w1 = e1 > 127 ? 16 : 1;
        const w2 = e2 > 127 ? 16 : 1;
        const w3 = e3 > 127 ? 16 : 1;
        const n = w0 + w1 + w2 + w3;
        if (n === 4 && data[s] === 0) { // 遠い海（色の無い所）
          data[r] = data[r + 1] = 128;
          continue;
        }
        const q0 = w0 / n;
        const q1 = w1 / n;
        const q2 = w2 / n;
        const q3 = w3 / n;
        const s1 = s + 4;
        const s2 = s + down;
        const s3 = s2 + 4;
        const t1 = t + 4;
        const t2 = t + down;
        const t3 = t2 + 4;
        data[o] = data[s]! * q0 + data[s1]! * q1 + data[s2]! * q2 + data[s3]! * q3 + 0.5;
        data[o + 1] = data[s + 1]! * q0 + data[s1 + 1]! * q1 + data[s2 + 1]! * q2 + data[s3 + 1]! * q3 + 0.5;
        data[o + 2] = data[s + 2]! * q0 + data[s1 + 2]! * q1 + data[s2 + 2]! * q2 + data[s3 + 2]! * q3 + 0.5;
        data[r] = data[t]! * q0 + data[t1]! * q1 + data[t2]! * q2 + data[t3]! * q3 + 0.5;
        data[r + 1] = data[t + 1]! * q0 + data[t1 + 1]! * q1 + data[t2 + 1]! * q2 + data[t3 + 1]! * q3 + 0.5;
        data[r + 2] = data[t + 2]! * q0 + data[t1 + 2]! * q1 + data[t2 + 2]! * q2 + data[t3 + 2]! * q3 + 0.5;
        data[r + 3] = data[t + 3]! * q0 + data[t1 + 3]! * q1 + data[t2 + 3]! * q2 + data[t3 + 3]! * q3 + 0.5;
      }
    }
    // S: 甲板の側は甲板どうしで平均する（舷の際で海の側の値が混ざらない）
    const hw = cw >> 1;
    const hh = ch >> 1;
    for (let page = 0; page < 4; page++) {
      const px = p[4] + (page >> 1) * (rw >> L);
      const py = p[5] + (page & 1) * (rh >> L);
      const qx = q[4] + (page >> 1) * hw;
      const qy = q[5] + (page & 1) * hh;
      for (let j = 0; j < hh; j++) {
        let s = ((py + j * 2) * w + px) * 4;
        let o = ((qy + j) * w + qx) * 4;
        // 影の画素 1 つの内外は、同じ所の A の段（L − 1 の 2 倍の細かさ）の距離で見る
        let e = ((p[1] + j * 4 + 1) * w + p[0]) * 4 + 7;
        const down = w * 4;
        for (let i = 0; i < hw; i++, s += 8, o += 4, e += 16) {
          const f0 = data[e]! > 127 ? 1 : 0;
          const f1 = data[e + 8]! > 127 ? 1 : 0;
          const f2 = data[e + down * 2]! > 127 ? 1 : 0;
          const f3 = data[e + down * 2 + 8]! > 127 ? 1 : 0;
          const n = f0 + f1 + f2 + f3;
          if (n === 0) { // 海の側の影は読まれない（海に落ちる影は距離の面から）。舷の際の補間のために日なたにしておく
            data[o] = data[o + 1] = data[o + 2] = data[o + 3] = 255;
            continue;
          }
          const deck = n >= 2 ? 1 : 0;
          const m = deck === 1 ? n : 4 - n;
          for (let c = 0; c < 4; c++) {
            let v = 0;
            if (f0 === deck) v += data[s + c]!;
            if (f1 === deck) v += data[s + 4 + c]!;
            if (f2 === deck) v += data[s + down + c]!;
            if (f3 === deck) v += data[s + down + 4 + c]!;
            data[o + c] = v / m + 0.5;
          }
        }
      }
    }
  }
}
