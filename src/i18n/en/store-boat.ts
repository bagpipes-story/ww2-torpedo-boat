// 殴り込みの魚雷艇の補強 15 品（v0.14.0）の英語: data/store.json の allies の tier pt の名と説明（id ごと）。日本語の desc_ja と同じ数を全部含む（tests/raid-class-upgrades）。
// 数は i18n/en/store-fittings と同じ作法で字の表に持つ（0 番目が今・k 番目が Lv{k}）。史実の一言は日本語と同じ事実まで（出どころと確かさは data の source）。値の import は ./format だけ（R8）。
import { NBSP as N } from './format';

type AllyRowEn = { readonly name: string; readonly short: string; readonly desc: string };

const SPEED = ['39', '41', '43', '45'];
const ACCEL = ['', '1.1', '1.15', '1.2'];
const LASTS = ['5', '8', '10', '12'];
const AGAIN = ['20', '15', '14', '13'];
const RUN = ['27', '33.5', '37', '40'];
const HULL = ['100', '125', '165', '205'];
const STANDS = ['2', '3', '4', '5'];
const SALVOS = ['', '1', '2', '3'];
const SILENT = ['', '6', '8', '10'];
const TAIL = 'Every squad, always on';

interface Chain {
  readonly key: string;
  readonly name: string;
  readonly desc: (k: number) => string;
}
const CHAINS: readonly Chain[] = [
  {
    key: 'engine', name: 'engine overhaul',
    desc: (k) => `Your boats' top speed is ${SPEED[k - 1]} → ${SPEED[k]}${N}kt, acceleration ×${ACCEL[k]}. ${k === 2 ? 'The Packard engine grew from 1,200 to 1,500 hp during the war' : `The quiet limit stays 18${N}kt`}. ${TAIL}`,
  },
  {
    key: 'smoke', name: 'large smoke generator',
    desc: (k) => `Your boats' smoke lasts ${LASTS[k - 1]} → ${LASTS[k]}${N}s, the next is ready in ${AGAIN[k - 1]} → ${AGAIN[k]}${N}s. ${['', '', 'The screen has no gaps. ', 'They can lay it almost without a break. '][k]}${TAIL}`,
  },
  {
    key: 'mk13', name: 'Mk 13 torpedoes',
    desc: (k) =>
      k === 1
        ? `Your boats carry Mk${N}13 torpedoes instead of Mk${N}8 (${RUN[0]} → ${RUN[1]}${N}kt). Still 4 a boat. ${TAIL}`
        : `Your boats' Mk${N}13 torpedoes run at ${RUN[k - 1]} → ${RUN[k]}${N}kt. ${k === 2 ? `They arrive before ships can turn. The real one stayed at ${RUN[1]}${N}kt: a game assumption` : `The speed of the Mk${N}25, its successor, too late for the war (a game assumption)`}. ${TAIL}`,
  },
  {
    key: 'hull', name: 'hull armor',
    desc: (k) => `${k === 1 ? "Steel plates around the wheelhouse and engines: your boats' hull is" : "Your boats' hull is"} ${HULL[k - 1]} → ${HULL[k]}. It stands ${STANDS[k]} of the common 40-damage shells${k === 1 ? ` (was${N}${STANDS[0]})` : ''}. ${TAIL}`,
  },
  {
    key: 'rocket', name: 'rockets',
    desc: (k) =>
      k === 1
        ? `On the run in, each squad fires a salvo of 5-inch rockets at a nearby escort (${SALVOS[1]} a night): its searchlight and guns stop for ${SILENT[1]}${N}s. In 1945 some boats carried 2 launchers of 8. ${TAIL}`
        : `Each squad fires ${SALVOS[k - 1]} → ${SALVOS[k]} rocket salvos a night. An escort that is hit loses its searchlight and guns for ${SILENT[k - 1]} → ${SILENT[k]}${N}s. ${TAIL}`,
  },
];

/** 魚雷艇の補強の 15 行（id は data と同じ: 1 段目は raid_pt_<鍵>・2 段目から _<k>。i18n/en/store の RAID_ALLY_EN に足す） */
export function boatRowsEn(): Record<string, AllyRowEn> {
  const out: Record<string, AllyRowEn> = {};
  for (const c of CHAINS) {
    for (let k = 1; k <= 3; k++) {
      const name = `PT boat ${c.name} Lv${k}`;
      out[k === 1 ? `raid_pt_${c.key}` : `raid_pt_${c.key}_${k}`] = { name, short: name, desc: c.desc(k) };
    }
  }
  return out;
}
