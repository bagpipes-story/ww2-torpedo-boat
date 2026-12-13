// 米PT と日本の任務の固有の文の英語（v0.11.0 S4a）: 米PT の 2 行目（航過・接触・平常・13mm の射撃と出来事・追撃と連射）と Result の 4 行と状況の行の頭、
// 味方の大発の輸送隊（jp_01）と隼艇（jp_01 のハード）の行と Result・世界の札、機関の不調（jp_05）の行と右下の字と Result。
// 日本語は ui/pt-lines・pt-gun-lines・pt-chase-lines・convoy-lines・gunboat-lines・engine-lines のまま（使う所で isEn() ? 英語 : 日本語）。値の import は ./format・./hud だけ（R8）。
// 名（PT の隊・隼艇・砲・沈む時の言葉）は data とテレメトリの日本語の値をキーに引く（表に無ければ一般の語＝日本語を出さない）。距離と方角は呼ぶ側がキーから出して渡す。
// 長さ（tests/i18n-jp-hud）: 2 行目は W 1280 で lineFitScale に縮んでも 16 px 以上・世界の札と右下の字は日本語の幅の内。
import { NBSP, SEP, count } from './format';

const m = (n: number): string => `${n}${NBSP}m`;
const kt = (n: number): string => `${n}${NBSP}kt`;
const sec = (n: number): string => `${n}${NBSP}s`;

// ---------- 名（data・テレメトリの日本語の値ごと） ----------

/** HUD の PT の隊の名（1 隻。テレメトリの ptNames.nameJa＝記録の name_short_ja。鍵が無い＝米PT は 'PT'） */
const PT_HUD_NAME_EN: Readonly<Record<string, string>> = { Sボート: 'S-boat' };
export const ptHudNameEn = (nameJa: string | undefined): string => (nameJa === undefined ? 'PT' : (PT_HUD_NAME_EN[nameJa] ?? 'PT'));
/** 13mm・機銃で沈めた時の言葉（config/pt-look-data の燃料ごとの言葉の値） */
const PT_SUNK_EN: Readonly<Record<string, string>> = { ガソリンに引火: 'Gasoline fire', 炎上: 'Ablaze' };
export const ptSunkWordEn = (ja: string | undefined): string => (ja === undefined ? 'Gasoline fire' : (PT_SUNK_EN[ja] ?? 'Ablaze'));
/** 隼艇の名（data の hard.gunboat.label_ja の値） */
const GUNBOAT_NAME_EN: Readonly<Record<string, string>> = { 隼艇: 'Hayabusa' };
export const gunboatNameEn = (ja: string): string => GUNBOAT_NAME_EN[ja] ?? 'Gunboat';
/** 砲の名（boats.json の gun_battery.label_ja から「機銃」を除いた値。英字だけの名はそのまま） */
const GUN_LABEL_EN: Readonly<Record<string, string>> = {
  '40mm・37mm・20mm・12.7mm': '40/37/20/12.7mm',
  '40mm・20mm・12.7mm': '40/20/12.7mm',
  '12.7mm連装×2': '12.7mm twin ×2',
};
export const gunLabelEn = (ja: string): string => GUN_LABEL_EN[ja] ?? (/^[\x20-\x7e]*$/.test(ja) ? ja : 'Gun');
/** tests だけが読む（表の鍵の一覧） */
export const PT_EN_KEYS = { names: Object.keys(PT_HUD_NAME_EN), sunk: Object.keys(PT_SUNK_EN), gunboats: Object.keys(GUNBOAT_NAME_EN), guns: Object.keys(GUN_LABEL_EN) } as const;

/** 隊の数え方（'2 PTs'・'1 S-boat'） */
export const ptCountEn = (n: number, nm: string): string => count(n, nm);

// ---------- 米PT の 2 行目（ui/pt-lines の ptLine） ----------

/** 航過の数「航過 n/m」 */
export const runsTallyEn = (n: number, max: number): string => `Runs ${n}/${max}`;
/** 連射の数「計 n 回」 */
export const totalTallyEn = (n: number): string => `Total ${n}`;
/** 被弾 N 発（HP −x） */
export const tookHitsEn = (h: number, hp: number): string => `Took ${count(h, 'hit')} (HP −${hp})`;

export const PT_LINE_EN = {
  silenced: (nm: string): string => `${nm} hit and silenced! It won't fire again`,
  /** 航過・掃射とかわし方（dir は短い方角） */
  pass: (nm: string, fired: boolean, straight: boolean, dir: string): string => `${nm} ${fired ? 'strafing' : 'attack run'}! ${straight ? 'Hold course, full speed away' : `Turn ${dir} at full speed`}`,
  clean: (tally: string): string => `Dodged! No hits${SEP}${tally}`,
  hit: (h: number, hp: number, tally: string): string => `${tookHitsEn(h, hp)}${SEP}${tally}`,
  noFire: (tally: string): string => `Run denied!${SEP}${tally}`,
  rushSeen: (nm: string, dir: string, d: number): string => `${nm} charging from ${dir} ${m(d)}${SEP}Turn on the red line`,
  rushHeard: (nm: string, dir: string): string => `${nm} engines heard${SEP}Charging from ${dir}`,
  /** 離脱（tail は輸送隊の「大発のそばへ戻れ」か ''） */
  breakOff: (nm: string, tail: string, hint: boolean): string => `${nm} breaking off${SEP}${tail}${hint ? 'Fire back: gun, bottom right' : 'Ready for the next red line'}`,
  slow: (nm: string, d: number, dir: string): string => `${nm} ${m(d)} (${dir})${SEP}Not spotted${SEP}Stay quiet, let it pass`,
  fast: (nm: string, d: number, det: number, quietKt: number): string => `${nm} ${m(d)}${SEP}Too fast! Spotted at ${m(det)}${SEP}${kt(quietKt)} or less`,
  unseen: (nm: string, alive: number): string => `${count(alive, nm)} on patrol${SEP}Slip past quietly, go home`,
  /** みな去る（dir は全部の語） */
  allSunk: (nm: string): string => `All ${nm}s sunk`,
  leaving: (nm: string, gone: boolean, dir: string): string => `${nm}s ${gone ? 'withdrew' : 'withdrawing'} ${dir}`,
  goneLine: (dawn: boolean, what: string, tail: string): string => `${dawn ? `Dawn${SEP}` : ''}${what}${SEP}${tail}`,
} as const;

// ---------- 13mm の射撃と出来事（ui/pt-gun-lines） ----------

export const PT_GUN_EN = {
  reload: (n: number): string => `Reloading${SEP}${sec(n)} left`,
  arc: `Out of arc${SEP}Turn your beam to it (no bow/stern fire)`,
  range: (r: number): string => `Out of range${SEP}Let it close to ${m(r)}`,
  none: (nm: string): string => `No ${nm} in sight to fire at`,
  head: (nm: string, d: number): string => `Firing${SEP}${nm} ${m(d)}`,
  fastFar: (eff: number, quietKt: number): string => `${SEP}Too far, too fast (within ${m(eff)}, ${kt(quietKt)} or less)`,
  fast: (quietKt: number): string => `${SEP}Too fast, shots scatter (${kt(quietKt)} or less)`,
  far: (eff: number): string => `${SEP}Too far (within ${m(eff)})`,
  hits: (n: number): string => `${SEP}Hits ${n} total`,
  /** 出来事の頭（自艇の砲） */
  suppress: (nm: string): string => `${nm} suppressed! Breaking off the chase`,
  sunk: (nm: string, word: string): string => `${nm} sunk! ${word}`,
  crew: (nm: string): string => `${nm} repelled! Casualties, withdrawing`,
  riddled: (nm: string): string => `${nm} repelled! Shot full of holes`,
  /** 足した連射の結果（who は 'You' か 'Burst'） */
  burstDenied: 'Burst denied',
  burstClean: (who: string): string => `${who}: no hits taken`,
  burstHit: (who: string, h: number, hp: number): string => `${who}: took ${count(h, 'hit')} (HP −${hp})`,
  you: 'You',
  burst: 'Burst',
  /** 残りの隻数（0 でない時） */
  left: (n: number): string => `${n} left`,
  returnHome: 'Return home',
} as const;
/** 隼艇・卯月の砲が起こした出来事の頭（ui/gunboat-lines の gunboatEventHeadJa） */
export const GUNBOAT_EVENT_EN = {
  suppress: (name: string): string => `${name} suppressed a PT! Chase broken off`,
  sunk: (name: string): string => `${name} sank 1 PT!`,
  drove: (name: string): string => `${name} repelled 1 PT!`,
} as const;

// ---------- 追撃と連射（ui/pt-chase-lines） ----------

export const PT_CHASE_EN = {
  retired: (nm: string): string => `${nm} hit and silenced! It won't fire again`,
  suppressed: (nm: string): string => `${nm} suppressed! Burst stopped`,
  burst: (nm: string, fired: boolean, dir: string, tail: string): string => `${nm} ${fired ? 'firing bursts' : 'in pursuit'}! From ${dir}${SEP}${tail}`,
  holdFire: 'Hold course, fire back',
  holdArc: (bow: boolean): string => `Hold course${SEP}${bow ? 'Bow' : 'Stern'} can't fire`,
  chase: (nm: string, dir: string, d: number, tail: string): string => `${nm} chasing from ${dir}${d > 0 ? ` ${m(d)}` : ''}${SEP}${tail}`,
  closeTo: (r: number): string => `Let it close to ${m(r)}`,
  fireHint: 'Fire back: gun, bottom right',
  fireBack: 'Fire back',
  resultDenied: (tally: string): string => `Burst denied!${SEP}${tally}`,
  resultClean: (tally: string): string => `Burst: no hits taken${SEP}${tally}`,
  resultHit: (h: number, hp: number, tally: string): string => `Burst: took ${count(h, 'hit')} (HP −${hp})${SEP}${tally}`,
} as const;

// ---------- 米PT の Result（ui/pt-lines の ptResultLines・ptHeadJa） ----------

export const PT_RESULT_EN = {
  noHits: 'No hits taken',
  onBarges: (n: number): string => ` (${n} on barges)`,
  bursts: (n: number): string => `${SEP}${count(n, 'burst')}`,
  dodged: (a: number, b: number): string => `${SEP}Dodged ${a}/${b}`,
  runs: (nm: string, n: number, onBarges: string, bursts: string, dodged: string, hits: string): string => `${nm} runs ${n}${onBarges}${bursts}${dodged}${SEP}${hits}`,
  slipped: (nm: string): string => `Slipped past the ${nm}s unseen`,
  neverSeen: (nm: string): string => `The ${nm}s never spotted you`,
  spotted: (convoyNm: string | null, n: number, firstM: number, band: string, lost: number): string =>
    `${convoyNm === null ? 'Spotted' : `${convoyNm} contacts`} ${n}× (first ${m(firstM)}${SEP}${band})${SEP}Shook off ${lost}×`,
  notSpotted: (nm: string, closest: string): string => `Not spotted${SEP}Closest ${nm} ${closest}${NBSP}m`,
  warn: (minS: string, shots: number): string => `Warning to first shot: min ${minS}${NBSP}s${SEP}Rounds at you ${shots}`,
  gunIdle: (gun: string): string => `${gun} did not fire`,
  gun: (gun: string, shots: number, hits: number, pct: string, supp: string, retired: number, sunk: number): string =>
    `${gun} fired ${shots}${SEP}Hits ${hits} (${pct})${supp}${SEP}Repelled ${retired}${SEP}Sunk ${sunk}`,
  pctUnder1: '<1%',
  suppressed: (n: number): string => `${SEP}Suppressed ${n}`,
  /** 最初に見つかった時の帯の代わり（大発・閃光） */
  bandBarge: 'Barge',
  bandFlash: 'Gun flash',
  /** 状況の行の頭 */
  sunk: (n: number): string => `Sunk ${n}`,
  retired: (n: number): string => `Repelled ${n}`,
  leftAtDawn: 'Left (dawn)',
  gone: 'Gone',
  active: (n: number): string => `${n} active`,
  head: (nm: string, parts: readonly string[]): string => `${nm}: ${parts.join(SEP)}`,
} as const;

// ---------- 味方の大発の輸送隊（ui/convoy-lines。jp_01） ----------

export const FIGHT_BACK_EN = 'Close in and fire back';
export const CONVOY_EN = {
  wait: 'Wait for the barges to land',
  waitShort: 'Wait for the landing',
  waitShore: (d: number): string => `Wait for the barges to land  ${m(d)} to shore`,
  normal: (d: number, alive: number, dir: string): string => `Barges ${m(d)} to shore${SEP}${count(alive, 'PT')} patrolling${dir === '' ? '' : ` to the ${dir}`}`,
  slow: (d: number, dir: string): string => `PT ${m(d)} (${dir})${SEP}Not aware yet${SEP}Stand by the barges`,
  pass: (fired: boolean): string => `PT ${fired ? 'strafing' : 'attack run'}! At the barges${SEP}${FIGHT_BACK_EN}`,
  rushSeen: (dir: string, d: number): string => `PT charging from ${dir} ${m(d)}${SEP}At the barges${SEP}${FIGHT_BACK_EN}`,
  rushHeard: (dir: string): string => `PT engines heard${SEP}Charging from ${dir}${SEP}At the barges`,
  saved: (tally: string): string => `Barges saved! Run denied${SEP}${tally}`,
  noFire: (tally: string): string => `Run on barges, no fire${SEP}${tally}`,
  clean: (tally: string): string => `Barges: no hits taken${SEP}${tally}`,
  hit: (h: number, hp: number, tally: string): string => `Barges took ${count(h, 'hit')} (HP −${hp})${SEP}${tally}`,
  breakTail: (d: number): string => `Back to the barges (${m(d)})${SEP}`,
  landedLeft: (a: number, t: number, left: number): string => `Barge landed ${a}/${t}${SEP}${left} left`,
  landedHome: (a: number, t: number): string => `Barges landed ${a}/${t}${SEP}Return home`,
  sunkLeft: (left: number): string => `1 barge sunk${SEP}${left} left${SEP}${FIGHT_BACK_EN}`,
  wiped: `Barges wiped out${SEP}Return home`,
  sunkHome: (a: number, t: number): string => `1 barge sunk${SEP}Landed ${a}/${t}${SEP}Return home`,
  /** 呼びかけの頭（後ろに「Return home  N m」） */
  callWiped: `Barges wiped out${SEP}`,
  callLanded: (a: number, t: number): string => `Barges landed ${a}/${t}${SEP}`,
  /** Result の 1 行目（verdict: 'met'・'no return'・'missed'） */
  result: (a: number, t: number, sunk: number, quota: number, verdict: string | null, hits: number, sailing: number): string =>
    `${verdict === null ? `Barges landed ${a}/${t}${SEP}Sunk ${sunk} (quota ${quota})` : `Barges landed ${a}/${t} (quota ${quota}${SEP}${verdict})${SEP}Sunk ${sunk}`}${SEP}Hits on barges ${hits}${sailing > 0 ? `${SEP}Under way ${sailing}` : ''}`,
  verdictMet: 'met',
  verdictNoReturn: 'no return',
  verdictMissed: 'missed',
  head: (a: number, t: number, ptHead: string): string => `Barges ${a}/${t}${SEP}${ptHead}`,
} as const;
/** 世界の札（config/convoy-config の CONVOY_MARKER_LABEL・CONVOY_TARGET_LABEL・CONVOY_BEACHED_LABEL・CONVOY_LANDING_MARK_LABEL） */
export const CONVOY_LABEL_EN = { barge: 'Barge', targeted: 'Barge\nTargeted', landed: 'Landed', landingPoint: 'Landing point' } as const;

// ---------- 隼艇（ui/gunboat-lines。jp_01 のハード） ----------

export const GUNBOAT_EN = {
  /** 狙われている隼艇（dir は短い方角） */
  aim: (name: string, dir: string): string => `At the ${name} (${dir})`,
  pass: (what: string, aim: string): string => `PT ${what}! ${aim}${SEP}${FIGHT_BACK_EN}`,
  whatBurst: 'firing bursts',
  whatPursuit: 'in pursuit',
  whatStrafe: 'strafing',
  whatRun: 'attack run',
  rushSeen: (dir: string, d: number, aim: string): string => `PT charging from ${dir} ${m(d)}${SEP}${aim}`,
  rushHeard: (dir: string, aim: string): string => `PT engines heard${SEP}Charging from ${dir}${SEP}${aim}`,
  chase: (dir: string, d: number, aim: string): string => `PT chasing from ${dir}${d > 0 ? ` ${m(d)}` : ''}${SEP}${aim}`,
  saved: (name: string, tally: string): string => `${name} saved! Run denied${SEP}${tally}`,
  noFire: (name: string, burst: boolean, tally: string): string => `${burst ? 'Burst' : 'Run'} on the ${name}, no fire${SEP}${tally}`,
  clean: (who: string, tally: string): string => `${who}: no hits taken${SEP}${tally}`,
  hit: (who: string, h: number, hp: number, max: number, tally: string): string => `${who} took ${count(h, 'hit')} (HP ${hp}/${max})${SEP}${tally}`,
  whoBurst: (name: string): string => `${name} (burst)`,
  sunkEvent: (name: string): string => `${name} sunk${SEP}Guard the barges yourself`,
  beachTail: (name: string): string => `${SEP}${name} stays at the beach`,
  /** Result の 1 行 */
  resultSunk: (name: string, s: number): string => `${name} sunk (${sec(s)})`,
  resultAlive: (name: string, hp: number, max: number): string => `${name} survived HP ${hp}/${max}`,
  resultIdle: 'did not fire',
  resultGun: (hits: number, shots: number, retired: number, sunk: number, supp: number): string =>
    `Hits ${hits}/${shots}${SEP}Repelled ${retired}${sunk > 0 ? `${SEP}Sunk ${sunk}` : ''}${SEP}Suppressed ${supp}`,
  result: (head: string, gun: string, attacked: number): string => `${head}${SEP}${gun}${SEP}Targeted ${attacked}×`,
} as const;
/** 隼艇の絵の札（systems/gunboat の「隼艇（浜） HP 44／狙われている」の英語。hp < 0 は満ちている＝出さない） */
export const gunboatLabelEn = (ja: string, beach: boolean, hp: number, aimed: boolean): string => `${gunboatNameEn(ja)}${beach ? ' (beach)' : ''}${hp >= 0 ? ` HP ${hp}` : ''}${aimed ? '\nTargeted' : ''}`;

// ---------- 機関の不調（ui/engine-lines。jp_05） ----------

export const ENGINE_EN = {
  event: `Engine overheating${SEP}Full speed will fail it (cruise or less cools)`,
  final: 'Engine at limit! Drop to cruise or less (or it fails)',
  cooling: `Engine at limit${SEP}Cooling at cruise or less`,
  limp: (maxKt: number, s: number): string => `Engine failing${SEP}Max ${kt(maxKt)} (${sec(s)} left)`,
  /** 米PT の行の後ろの札（0 なし・1 限界・2 不調） */
  tags: ['', `${SEP}Own engine: limit`, `${SEP}Own engine: failing`] as readonly string[],
  /** 右下の字（平常・過熱・限界）と不調 */
  gauge: ['Engine heat', 'Engine hot', 'Engine limit'] as readonly string[],
  gaugeLimp: (s: number): string => `Engine fail ${sec(s)}`,
  resultLimp: (limps: number, s: number, finals: number): string => `Engine failed ${count(limps, 'time')} (${sec(s)} total)${SEP}Limit ${count(finals, 'time')}`,
  resultFinal: (finals: number): string => `Engine limit ${count(finals, 'time')}${SEP}No failure`,
  resultWarn: (warns: number): string => `Engine hot ${count(warns, 'time')}${SEP}No limit`,
  resultNone: 'Engine never overheated',
} as const;
