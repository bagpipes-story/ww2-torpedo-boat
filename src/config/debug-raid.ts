// ?debug&raid=<面>（v0.10.1 S1a。殴り込みモードの戦闘へ直行する試しの URL。CLAUDE.md §2「殴り込みモード」）の読み出し。S1a は Title・編成・結果の画面がまだ無いので、iPhone ではこの URL で試す。
// game-config の DEBUG_RAID_OVERRIDE（港内空襲の上書き）がこのファイルを読むので、ここは game-config を import しない（?debug の判定は DEBUG_ENABLED と同じ式）。
// - &raid=<面>: &title の無い直行だけ（面は 1 以上の整数）。&title のある通しの &raid は今までどおり港内空襲の上書き。
// - &raidforce=<隊>,<駆逐艦>（既定は全戦力 4,2）・&doctrine=<assault|decoy_stealth|envelop|waves|auto>（既定 auto）・&seed=N（既定 1）。範囲と語は scenes/raid-scene が data で直す。
const QUERY = typeof window !== 'undefined' && window.location.search.includes('debug') ? new URLSearchParams(window.location.search) : null;

function raidStage(): number {
  const v = QUERY ? QUERY.get('raid') : null;
  if (QUERY === null || QUERY.has('title') || v === null || !/^\d+$/.test(v)) return NaN;
  const n = Number(v);
  return n >= 1 ? n : NaN;
}

/** 殴り込みの直行の面（無ければ NaN＝ふだんの流れ） */
export const DEBUG_RAID_STAGE = raidStage();

/** 整数の語（無いか読めなければ NaN） */
function intOf(v: string | undefined): number {
  return v !== undefined && /^\d+$/.test(v) ? Number(v) : NaN;
}

/** 編成の上書き [隊, 駆逐艦]（&raidforce。無いか読めない数は NaN＝全戦力の値） */
export const DEBUG_RAID_FORCE: readonly [number, number] = (() => {
  const v = Number.isFinite(DEBUG_RAID_STAGE) && QUERY ? QUERY.get('raidforce') : null;
  if (v === null) return [NaN, NaN];
  const [a, b] = v.split(',');
  return [intOf(a), intOf(b)];
})();

/** 全体方針の語（&doctrine。無ければ null＝自動） */
export const DEBUG_RAID_DOCTRINE: string | null = Number.isFinite(DEBUG_RAID_STAGE) && QUERY ? QUERY.get('doctrine') : null;

/** seed（&seed＝1 以上の整数。無ければ 1。もう一度は同じ夜） */
export const DEBUG_RAID_SEED: number = (() => {
  const n = QUERY ? Number(QUERY.get('seed')) : NaN;
  return Number.isInteger(n) && n >= 1 ? n >>> 0 : 1;
})();
