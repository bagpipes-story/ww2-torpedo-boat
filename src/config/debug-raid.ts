// ?debug&raid=<面>（v0.10.1 S1a。殴り込みモードの戦闘へ直行する試しの URL。CLAUDE.md §2「殴り込みモード」）の読み出し。S1a は Title・編成・結果の画面がまだ無いので、iPhone ではこの URL で試す。
// game-config の DEBUG_RAID_OVERRIDE（港内空襲の上書き）がこのファイルを読むので、ここは game-config を import しない（?debug の判定は DEBUG_ENABLED と同じ式）。
// - &raid=<面>: &title の無い直行だけ（面は 1 以上の整数）。&title のある通しの &raid は今までどおり港内空襲の上書き。
// - &raidforce=<隊>,<駆逐艦>（既定は data の上限＝全戦力。v0.10.3 から駆逐艦の上限は 3 で 4,3）・&doctrine=<assault|decoy_stealth|envelop|waves|auto>（既定 auto）・&seed=N（既定 1）。範囲と語は scenes/raid-scene が data で直す。
// v0.10.1 S1b: &raidopen（13 任務の達成が無くても Title に「殴り込み」を出す）・&raidown=<隊>,<駆逐艦>（編成の画面の手持ちの写し。ストアの味方の品の前の試し）。
//   殴り込みの上書きのどれかがあれば面の進みは写し（DEBUG_RAID_MEMORY → Boot が systems/raid-storage の enableRaidMemory。保存しない）。
// v0.10.4 S2: &noair（直行の夜の水上機を切る＝面の floatplanes を null にした写し）・&airnow（直行の夜の水上機が哨戒点を待たず、航跡を見た最初の判定で寄る＝凍結の forceTrigger）。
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

/**
 * v0.13.1 S2: &tiers=dd,cl,ca,bb（ドックの順の段。ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップ」を買わずに試す）。直行の夜と編成の画面の段の写し
 * （保存しない）。読めない語は駆逐艦。無ければ null＝ストアの持ち物のまま
 */
export const DEBUG_RAID_TIERS: readonly number[] | null = (() => {
  const v = QUERY ? QUERY.get('tiers') : null;
  if (v === null) return null;
  const ids = ['dd', 'cl', 'ca', 'bb', 'av'];
  return v.split(',').map((t) => Math.max(0, ids.indexOf(t.trim())));
})();

/** v0.10.4 S2: &noair（直行の夜の水上機を切る）・&airnow（最初の接近を待たない） */
export const DEBUG_RAID_NOAIR: boolean = Number.isFinite(DEBUG_RAID_STAGE) && QUERY !== null && QUERY.has('noair');
export const DEBUG_RAID_AIRNOW: boolean = Number.isFinite(DEBUG_RAID_STAGE) && QUERY !== null && QUERY.has('airnow');

/** &raidopen（v0.10.1 S1b）: Title に「殴り込み」を出す（保存しない＝systems/raid-entry の raidIsOpen だけが読む） */
export const DEBUG_RAID_OPEN: boolean = QUERY !== null && QUERY.has('raidopen');

/** &raidown=<隊>,<駆逐艦>（v0.10.1 S1b）: 編成の画面の手持ちの写し（無いか読めない数は NaN＝data の手持ちのまま。範囲は systems/raid-entry が data で直す） */
export const DEBUG_RAID_OWN: readonly [number, number] = (() => {
  const v = QUERY ? QUERY.get('raidown') : null;
  if (v === null) return [NaN, NaN];
  const [a, b] = v.split(',');
  return [intOf(a), intOf(b)];
})();

/** &raidreached=N（v0.14.0）: 届いた面の写し＝N−1 面まで勝った端末（30 面の時代の品を試すなら 31）。編成の画面の面とストアの時代が読む。保存しない。無いか 1 より小さければ NaN */
export const DEBUG_RAID_REACHED: number = (() => {
  const n = intOf(QUERY?.get('raidreached') ?? undefined);
  return n >= 1 ? n : NaN;
})();

/**
 * &ups=<補強の id をコンマで>（v0.14.0。all で表の全部）: 持ち物に関わらずその補強（魚雷艇 raid_pt_*・艦級 raid_dd_* など）で出撃する写し。直行の夜と編成の画面からの出撃が読む。
 * 直行の夜は前からの &custom=<id>|all も同じに読む（任務の装備の id は殴り込みの補強の表に無い＝効かない）。無ければ null
 */
export const DEBUG_RAID_UPS: readonly string[] | null = (() => {
  const v = QUERY ? QUERY.get('ups') : null;
  return v === null ? null : v.split(',').filter((x) => x !== '');
})();

/** 殴り込みの上書きがあるか（面の進みを写しにする。直行・&raidopen・&raidown・&raidreached・&ups） */
export const DEBUG_RAID_MEMORY: boolean = Number.isFinite(DEBUG_RAID_STAGE) || DEBUG_RAID_OPEN || (QUERY !== null && QUERY.has('raidown')) || Number.isFinite(DEBUG_RAID_REACHED) || DEBUG_RAID_UPS !== null;
