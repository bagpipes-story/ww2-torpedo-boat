// Briefing の英語の 6 行（v0.11.0 S2）。core/briefing の briefingRows（日本語）と同じ分かれ方・同じ鍵で、句だけ英語（i18n/en/briefing）。日本語の行の関数は 1 字も変えない。
// BriefingNumbers の *Ja の鍵には、英語の時は systems/briefing-numbers が英語の句を入れる（方角は英語の語）。BriefingText の目的・成功・月の言い換えは config/briefing-data の
// briefingRecordEn が英語に差し替える。Phaser 非依存。確保は Briefing を作るときの 1 回だけ（§7）。
import { compassJa, type BriefingNumbers, type BriefingRow, type BriefingText } from './briefing';
import { RAID_EVENT_ID } from './sortie';
import { BRIEF_EN, BRIEF_LABELS_EN as L, absentEn, dawnClockEn, dirEn, enemyFromEn, fuelEn, gunsEn, homeTailEn, moonEn, sightEn, sightOnlyEn, torpedoesEn } from '../i18n/en/briefing';
import { NBSP, SEP } from '../i18n/en/format';

/** 長い句の前の区切り（「·」の後ろを NBSP にして、折り返しが「·」の前で起き、句が「·」ごと次の行へ行く＝日本語の ` ・ ` と同じ） */
const SEP_KEEP = ` ·${NBSP}`;

/** 出てきた順に、同じ id はまとめて「名前 ×N」、', ' でつなぐ。空なら 'None' */
export function enemyCountsEn(ids: readonly string[], nameOf: (id: string) => string): string {
  const order: string[] = [];
  const count = new Map<string, number>();
  for (const id of ids) {
    if (!count.has(id)) order.push(id);
    count.set(id, (count.get(id) ?? 0) + 1);
  }
  return order.length === 0 ? BRIEF_EN.none : order.map((id) => `${nameOf(id)} ×${count.get(id)!}`).join(', ');
}

/** skip を除いて ', ' でつなぐ。空なら 'None' */
export function hazardsEn(ids: readonly string[], labelOf: (id: string) => string, skip: readonly string[]): string {
  const out = ids.filter((id) => !skip.includes(id)).map(labelOf);
  return out.length === 0 ? BRIEF_EN.none : out.join(', ');
}

/** 条件の武器の句（区切りの「·」から。もう一つの兵装の一言は後ろに SEP_KEEP で） */
function weaponPartEn(n: BriefingNumbers): string {
  const sec = n.secondaryJa ? `${SEP_KEEP}${n.secondaryJa}` : '';
  if (n.weaponJa !== undefined) return `·${NBSP}${n.weaponJa}${sec}`;
  return `· ${n.gunsLabel ? gunsEn(n.gunsLabel) : torpedoesEn(n.torpedoes)}${sec}`;
}

/** Briefing の 6 行の英語（briefingRows と同じ並び・同じ鍵。ラベルは Goal・Success・Moon|Time・Enemy・Hazards・Terms） */
export function briefingRowsEn(t: BriefingText, n: BriefingNumbers, nameOf: (id: string) => string, labelOf: (id: string) => string): BriefingRow[] {
  const gal = Number.isInteger(n.fuelGal) ? String(n.fuelGal) : n.fuelGal.toFixed(1);
  const hl = n.hazardLabelsJa;
  const hazardOf = hl ? (id: string): string => hl[id] ?? labelOf(id) : labelOf;
  const enemy = n.enemyRowJa !== undefined ? [...new Set(t.enemyIds)].map(nameOf).join(', ') : enemyCountsEn(t.enemyIds, nameOf);
  const moon = t.moonLabelJa ?? moonEn(t.moon);
  const absent = (t.absentHazardIds ?? []).map(hazardOf);
  return [
    { label: L.objective, text: t.objective },
    { label: L.success, text: `${t.success}${n.successTailJa ?? homeTailEn(n.homeFromJa ?? dirEn(compassJa(n.homeX, n.homeY, n.boundsW, n.boundsH)))}` },
    n.dayRowJa !== undefined
      ? { label: L.time, text: `${moon}${SEP}${n.dayRowJa}` }
      : { label: L.moon, text: `${moon}${SEP}${n.airDetectJa ? `${sightOnlyEn(n.visM)}${SEP}${n.airDetectJa}` : sightEn(n.visM, n.detectCruiseM, n.detectSilentM)}${n.radarJa ? `${SEP_KEEP}${n.radarJa}` : ''}` },
    { label: L.enemy, text: `${enemy}${n.enemyAtJa ? ` (${n.enemyAtJa})` : n.enemyFromJa ? enemyFromEn(n.enemyFromJa) : ''}${n.enemyRowJa !== undefined ? `${SEP}${n.enemyRowJa}` : ''}${n.allyJa ? `${SEP_KEEP}${n.allyJa}` : ''}` },
    { label: L.hazards, text: `${hazardsEn(t.hazardIds, hazardOf, [RAID_EVENT_ID])}${absentEn(absent)}${n.hazardTailJa ? `${SEP_KEEP}${n.hazardTailJa}` : ''}` },
    {
      label: L.terms,
      text: `${n.clockJa ?? dawnClockEn(n.durationS, n.dawnJa)}${SEP}${fuelEn(gal)}${n.fuelNoteJa ?? ''} ${weaponPartEn(n)}${n.aimAssistJa ? `${SEP}${n.aimAssistJa}` : ''}${n.landingJa ? `${SEP_KEEP}${n.landingJa}` : ''}${n.repassJa ? `${SEP_KEEP}${n.repassJa}` : ''}`,
    },
  ];
}
