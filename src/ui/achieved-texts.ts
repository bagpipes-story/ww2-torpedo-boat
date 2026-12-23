// Title の任務の行の達成の印（v0.9.0 IP2。IP3 で 1 つに: ユーザーの言葉 2026-11-27「別にメニュー画面に「史実カスタム」を記録・表示してほしい訳ではなく」）の文と置き方。
// 文: どれかの形（ハード・史実モード・カスタムを問わず）で達成した任務は「✓ 達成」だけ（IP2 の「 ・ ハード ・ 史実（カスタム）」の札と 2 段はやめた）。
// 頑張った証の形で達成した任務（core/achieved-record の historicalDefaultTrophy。v0.9.0 IP4 からハード × 史実 × デフォルト・ハードの違いの無い jp_02・jp_05 は史実 × デフォルト）は
// 「✓ 達成」の左に小さなトロフィー（入る行だけ。今の 13 行はどの論理幅でも入る＝tests/achieved-texts）。
// v0.13.3 から印は任務の札と、選んでいる任務の中身に出す（ui/title-cards・ui/title-info）。Phaser・DOM を読まない。
import { TITLE_ACHIEVED_JA } from '../config/achieved-config';
import { historicalDefaultTrophy } from '../core/achieved-record';
import { pick } from '../i18n/lang';
import { EN_TITLE } from '../i18n/en/title';

/** 印の文（達成していなければ ''。1〜255 のどのビットでも「✓ 達成」） */
export function achievedMarkJa(mask: number): string {
  return Number.isInteger(mask) && mask >= 1 && mask <= 0xff ? pick(TITLE_ACHIEVED_JA, EN_TITLE.achieved) : '';
}

/** 任務の印: 文（達成していなければ ''）と、頑張った証の杯を出すか（hardVariant＝その任務にハードの違いがあればハード × 史実 × デフォルト・無ければ史実 × デフォルト） */
export interface TitleMark {
  readonly text: string;
  readonly trophy: boolean;
}
export function titleMark(mask: number, hardVariant: boolean): TitleMark {
  const text = achievedMarkJa(mask);
  return { text, trophy: text !== '' && historicalDefaultTrophy(mask, hardVariant) !== null };
}
