// 機関の不調（v0.6.5。jp_05）の定数。data（risk_events.json の engine_failure.params）ではない表示と ?debug の値だけを置く（ui-config.ts は 300 行を超えているので別ファイル）。
// 何も import しない（ui/engine-lines と config/engine-mission-data がテストの node から読まれても game-config → screen-fit の DOM を引かない）。
// 熱の帯は艇の札（ui/boat-card-side。v0.13.20）。

/** ?debug&enghot の出撃時の熱（spec-v065 §A.1・R11）: すぐ「過熱」が見え、全速の帯に入るまでの約 2 秒の冷えで warn_heat 0.6 を割らない */
export const DEBUG_ENGINE_HOT_HEAT = 0.75;

/** 2 行目の過熱の出来事（熱が warn_heat を下から越えた）を出す ms（赤い線・13mm の出来事・輸送隊の出来事の下では、出た秒の和が ENGINE_EVENT_MIN_SHOWN_MS になるまで待つ。spec §D.1） */
export const ENGINE_EVENT_SHOW_MS = 3500;
/** 過熱の出来事を「出た」とみなす 2 行目に出ていた ms の和（v0.6.5 のレビュー ux-2: 568 px の文は 1 秒では読めない。これより短く赤い線に替わられたら、線の後にまた出す） */
export const ENGINE_EVENT_MIN_SHOWN_MS = 2000;

