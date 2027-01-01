// 知らせの段と調子（v0.13.20。ui/line-desk・order-plate・info-line・turn-cue が分け合う。何も import しない）
/** 無し・知らせ（6 秒で沈む）・いつもの案内（6 秒で薄くなるが残る）・出来事（1.5 秒は譲らない）・今する事（自艇のそばの板） */
export const LINE_NONE = 0;
export const LINE_INFO = 1;
export const LINE_GUIDE = 2;
export const LINE_EVENT = 3;
export const LINE_ORDER = 4;
/** 前の出来事の 1.5 秒を待たない出来事（画面が別の隊へ動いた訳） */
export const LINE_URGENT = 5;
/** 調子: ふつう（白）・手柄（金）・悪い知らせ（先に出し、薄くしない。字は琥珀＝赤は板・札・舵輪だけ）・帰る段と味方（青） */
export const TONE_PLAIN = 0;
export const TONE_GOOD = 1;
export const TONE_BAD = 2;
export const TONE_HOME = 3;
/** 守ってほしい速さ（琥珀。板から移った「減速」） */
export const TONE_SLOW = 4;
