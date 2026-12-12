// Title の英語の文（v0.11.0 S1）: タブの名・ストアの点。Title が isEn() の時だけ呼ぶ（日本語の画面は今の文のまま）。任務の行の英語は core/briefing の menuEntries が作る。
// 英語は data/missions_seed.json を変えず id ごとの表（src/i18n/en/data-missions）から。表に無い id は日本語のまま出す（英語の画面の台本が漢字・かなで落とす）。
import { CAMPAIGNS_EN } from '../i18n/en/data-missions';
import { EN_TITLE } from '../i18n/en/title';
import { formatPoints } from './store-texts';

/** キャンペーンの名と短い名（表に無ければ渡した日本語） */
export function campaignNameEn(id: string, fallback: string): string {
  return CAMPAIGNS_EN[id]?.name ?? fallback;
}
export function campaignShortEn(id: string, fallback: string): string {
  return CAMPAIGNS_EN[id]?.short ?? fallback;
}

/** 左上のストアの 2 行目（点） */
export function storePointsEn(points: number): string {
  return EN_TITLE.storePoints(points, formatPoints(points));
}
