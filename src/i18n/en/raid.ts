// 殴り込みの英語（v0.11.0 S2 は一時停止の全体方針の段の分だけ。戦闘の HUD・編成の画面・結果の板の英語は後の段で足す）。
// 名は Raid（全体方針 Doctrine・隊 Squad）。日本語は ui/raid-lines の RAID_DOCTRINE_JA のまま（番号＝RAID_DOCTRINE_* の順）。値の import は ./format だけ（R8）。

/** 全体方針の名（RAID_DOCTRINE_JA と同じ並び: 強襲・陽動＋奇襲・包囲連携・波状攻撃・自動） */
export const RAID_DOCTRINE_EN: readonly string[] = ['Assault', 'Decoy + Stealth', 'Envelop', 'Waves', 'Auto'];
