// Result の現れ方の時計（v0.13.6。純粋）: t（ms）→ それぞれの物の進み 0〜1。tween を使わない＝飛ばすのは apply(∞) を 1 回。t = 0 は鐘の 1 打目（scene の create）。
export interface RevealIn { achieved: boolean; returned: boolean; /** 得点の項の値 */ values: readonly number[]; reward: boolean; /** 2 打目までの ms（config/sfx-config の SFX_RESULT_BELL.gapS × 1000） */ bellGapMs: number }
export interface RevealPlan { curtain: number; word: readonly [number, number]; wordMs: number; glow0: number; glowMs: number; rule: number; reason: number; block: number; gauges: number; strip: number; cells: number[]; total: number; store: number; reward: number; done: number }

export function revealPlan(r: RevealIn): RevealPlan {
  const two = r.returned; // 帰投は 2 打・それ以外は低い 1 打（systems/sfx-bus の sfxResultBell と同じ条件）
  const second = two ? r.bellGapMs : 0;
  const base = two ? second + 200 : 800;
  const cell0 = base + 330;
  const n = Math.max(1, r.values.filter((v) => v > 0).length);
  const step = Math.min(190, 1000 / n);
  const cells: number[] = [];
  let t = cell0;
  for (const v of r.values) {
    cells.push(t);
    t += v > 0 ? step : 45;
  }
  const total = t + 30;
  return {
    curtain: r.achieved ? 700 : 1200, word: [0, second], wordMs: two ? 200 : 850, glow0: second, glowMs: 1100, rule: second + 110,
    reason: base, block: base + 120, gauges: base + 220, strip: base + 200, cells, total, store: total + 130, reward: total + 260, done: total + (r.reward ? 640 : 380),
  };
}
export const seg = (t: number, t0: number, ms: number): number => (t >= t0 + ms ? 1 : t <= t0 ? 0 : (t - t0) / ms);
/** ボタンが現れる ms（受け付ける時 config/ui-config の RESULT_INPUT_DELAY_MS に現れ終わる） */
export const RESULT_BUTTON_FADE = { t0: 440, ms: 260 } as const;
/** 今までに数え上がった得点（升が出た瞬間に、その升の分だけ増える） */
export function revealSum(p: RevealPlan, values: readonly number[], t: number): number {
  let s = 0;
  for (let i = 0; i < values.length; i++) if (t >= p.cells[i]!) s += values[i]!;
  return s;
}
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
/** 曲線（v は 0〜1 の外でも端で止まる） */
export const easeSine = (v: number): number => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(v));
export const easeOutCubic = (v: number): number => 1 - (1 - clamp01(v)) ** 3;
export const easeOutQuart = (v: number): number => 1 - (1 - clamp01(v)) ** 4;
/** 行き過ぎて戻る（杯） */
export const easeOutBack = (v: number): number => {
  const k = clamp01(v) - 1;
  return 1 + 2.9 * k ** 3 + 1.9 * k ** 2;
};
