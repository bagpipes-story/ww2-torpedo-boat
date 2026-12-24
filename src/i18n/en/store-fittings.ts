// 殴り込みのストアの追加装備 15 品（v0.13.9）の英語: data/store.json の allies の 44 品の名と説明（id ごと）。日本語の desc_ja と同じ数を全部含む（tests/raid-class-upgrades）。
// 数は i18n/en/store-raid と同じ作法で字の表に持つ（0 番目が今・k 番目が Lv{k}）。史実の一言は日本語と同じ事実まで（出どころと確かさは data の source）。値の import は ./format だけ（R8）。数と単位・段と番号の間は NBSP（ほかの英語の表と同じ）。
import { NBSP as N } from './format';

type AllyRowEn = { readonly name: string; readonly short: string; readonly desc: string };

const CLS = { dd: 'Destroyer', cl: 'Light cruiser', ca: 'Heavy cruiser', bb: 'Battleship', av: 'Tender' } as const;
/** 今の値と段の値 */
const HEAR = ['', '800', '1,200', '1,600'];
const SPREAD = ['160', '136', '112', '96'];
/** CIC: 10 本の魚雷の隣どうしの間隔 度（扇の全体の幅ではない＝全体は 9 倍） */
const APART = ['3', '2.8', '2.6', '2.4'];
const HITS_AS = ['1', '1.5', '1.75', '2'];
const SHELLS = ['100', '90', '80', '70'];
const STAR = ['100', '90', '82', '75'];
const REACH = ['5,000', '5,400', '5,800', '6,200'];
const ROF = ['10', '13', '16', '20'];
const PUMP = ['', '8', '16', '24'];
const AA = ['', '2,500', '3,250', '4,000'];
const SINK = ['3', '4', '5'];
const MOUNTS = ['', '2', '3', '4'];
const GUNS = ['40', '52', '61', '70'];
const LAUNCH = ['20', '17', '14', '11'];
const KNOTS = ['87', '93', '99', '105'];
const CALL = ['', '100', '70', '50'];
const BOMB = ['100', '150', '200', '250'];

/** 1 本の鎖（id は data と同じ: 1 段目は raid_<段>_<鍵>・2 段目から _<k>） */
interface Chain {
  readonly tier: keyof typeof CLS;
  readonly key: string;
  readonly name: string;
  readonly levels: number;
  readonly desc: (k: number) => string;
}
const CHAINS: readonly Chain[] = [
  { tier: 'dd', key: 'sonar', name: 'sonar watch', levels: 3, desc: (k) => `Your destroyers hear a Type${N}93 at ${HEAR[k]}${N}m and turn to let it pass. 1 hit still sinks one. At Kula Gulf (7/1943) USS Radford heard and dodged torpedoes` },
  { tier: 'dd', key: 'cic', name: 'combat info center', levels: 3, desc: (k) => `Radar and lookouts report to one room: your destroyers' 5-inch spread is ${SPREAD[k - 1]} → ${SPREAD[k]}${N}m, the 10 torpedoes run ${APART[k]}° apart. USS Fletcher improvised one of the first in 1942` },
  {
    tier: 'dd', key: 'warhead', name: 'big warhead', levels: 3,
    desc: (k) => `Each hit by your destroyers' torpedoes counts as ${HITS_AS[k]}, not 1 (${k === 3 ? '1 sinks an escort destroyer' : 'for ships that take many hits'}). Still 10 torpedoes. The Mk${N}15's charge grew from 224${N}kg to about 370${N}kg`,
  },
  { tier: 'cl', key: 'flashless', name: 'flashless powder', levels: 3, desc: (k) => `Your light cruisers' gun flash shrinks: they take about ${SHELLS[k]}% of enemy shell hits. No help against Type${N}93. At Kula Gulf (7/1943) USS Helena ran out and was lost` },
  { tier: 'cl', key: 'star', name: 'star shells', levels: 3, desc: (k) => `Every 25${N}s your light cruisers hang a star shell over an enemy: all friendly ships' spread on it is ${STAR[k]}%. On some real nights US star shells fell short` },
  { tier: 'cl', key: 'reach', name: 'Mk 8 radar', levels: 3, desc: (k) => `Your light cruisers' 6-inch guns reach ${REACH[k - 1]} → ${REACH[k]}${N}m and fire sooner (5-inch and lookouts too). The Mk${N}3 gave range only; the Mk${N}8 also showed the splashes` },
  { tier: 'ca', key: 'ready', name: 'ready ammunition', levels: 3, desc: (k) => `Your heavy cruisers' 5-inch guns fire ${ROF[k - 1]} → ${ROF[k]} rounds/min each, with shells stacked at the mounts. The real gun fired 15 a minute, 22 in short bursts` },
  { tier: 'ca', key: 'pump', name: 'damage pumps', levels: 3, desc: (k) => `Your heavy cruisers win back ${PUMP[k]}% of hull a minute, and with it speed and guns (not torpedo holes). At Tassafaronga (1942) 3 of 4 torpedoed heavy cruisers were saved` },
  { tier: 'ca', key: 'vt', name: 'VT fuze', levels: 3, desc: (k) => `Shells that burst near a plane: your heavy cruisers' 5-inch guns shoot down floatplanes within ${AA[k]}${N}m (they come from stage${N}10). First kill: cruiser USS Helena, 1/1943` },
  { tier: 'bb', key: 'tds', name: 'torpedo defense', levels: 2, desc: (k) => `It takes ${SINK[k - 1]} → ${SINK[k]} Type${N}93 hits to sink your battleships. In 9/1942 USS North Carolina took 1 torpedo, fixed her list in minutes and kept station` },
  { tier: 'bb', key: 'battery', name: '5-inch director', levels: 3, desc: (k) => `${MOUNTS[k]} of your battleships' 5-inch mounts fight escort destroyers on their own (to 5,000${N}m, never the flagship). In 11/1942 USS Washington's did the same` },
  { tier: 'bb', key: 'power', name: 'backup power', levels: 3, desc: (k) => `Crippled battleships keep ${GUNS[k - 1]} → ${GUNS[k]}% of gun rate (and more speed). In 11/1942 USS South Dakota lost gun-control power for about 3 minutes from shock and hits` },
  { tier: 'av', key: 'radar', name: 'search radar', levels: 3, desc: (k) => `Black Cats launch at ${LAUNCH[k - 1]} → ${LAUNCH[k]}${N}s and fly to the enemy at ${KNOTS[k]}${N}kt: flares and bombs start sooner. Radar PBYs flew by night from Guadalcanal from 12/1942` },
  { tier: 'av', key: 'call', name: 'PT guide radio', levels: 3, desc: (k) => `At the boats' call a Black Cat lights the flagship about every ${CALL[k]}${N}s: for 15${N}s she won't fire at boats or run. Attack then! In the Solomons 1 plane a night guided PTs` },
  { tier: 'av', key: 'bomb', name: '1,000 lb bombs', levels: 3, desc: (k) => `Black Cat bombs hit harder (${BOMB[k - 1]} → ${BOMB[k]}); on the flagship they count towards torpedo hits. Squadrons dropped 500 and 1,000${N}lb bombs from masthead height` },
];

/** 追加装備の 44 行（i18n/en/store の RAID_ALLY_EN に足す） */
export function fittingRowsEn(): Record<string, AllyRowEn> {
  const out: Record<string, AllyRowEn> = {};
  for (const c of CHAINS) {
    for (let k = 1; k <= c.levels; k++) {
      const name = `${CLS[c.tier]} ${c.name} Lv${k}`;
      out[k === 1 ? `raid_${c.tier}_${c.key}` : `raid_${c.tier}_${c.key}_${k}`] = { name, short: name, desc: c.desc(k) };
    }
  }
  return out;
}
