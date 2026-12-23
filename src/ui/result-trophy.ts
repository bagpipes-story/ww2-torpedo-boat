// Result の杯（v0.9.0 IP5。ユーザーの言葉 2026-11-28「「ハード・史実・装備デフォルトで達成」と表示されるようにしてください。（任務終了時の画面も同じ）」）: この出撃が
// 頑張った証の形（ハードの違いのある任務はハード × 史実 × デフォルト、jp_02・jp_05 は史実 × デフォルト）で達成した時だけ、見出しのすぐ下に Briefing と同じ文と金の杯。
// 決めるのは core/achieved-record の sortieTrophy、文は config/trophy-config。杯の絵と置き方は ui/result-front（v0.13.6）。未達・ほかの形では ''。
import { briefTrophyJa } from '../config/trophy-config';
import { sortieTrophy } from '../core/achieved-record';
import type { Sortie } from '../core/sortie';
import { BRIEF_TROPHY_EN } from '../i18n/en/briefing';

/** Result の杯の文（無ければ ''）。hardVariant はその任務にハードの違いがあるか（config/mission-data の hasHardVariant。出撃のハードは sortie.hard） */
export function resultTrophyJa(achieved: boolean, sortie: Sortie, hardVariant: boolean): string {
  const t = sortieTrophy(achieved, { hard: sortie.hard, historical: sortie.historical, custom: sortie.custom !== undefined }, hardVariant);
  return t ? briefTrophyJa(t.hard) : '';
}

/** resultTrophyJa の英語（v0.11.0 S3b。Briefing と同じ語＝i18n/en/briefing の BRIEF_TROPHY_EN） */
export function resultTrophyEn(achieved: boolean, sortie: Sortie, hardVariant: boolean): string {
  const t = sortieTrophy(achieved, { hard: sortie.hard, historical: sortie.historical, custom: sortie.custom !== undefined }, hardVariant);
  return t ? (t.hard ? BRIEF_TROPHY_EN.hard : BRIEF_TROPHY_EN.plain) : '';
}
