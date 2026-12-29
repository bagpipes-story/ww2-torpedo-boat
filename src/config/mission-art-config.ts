// 任務の絵（礁・壕・沿岸砲・陸・暴風）を画面の裏で作る時間の決め（v0.13.17。assets/mission-art・systems/title-bake）。どれも ms。何も import しない。
/** [1 コマの目標（世界と画面の仕事を含めて、ここまで）, 必ず使う下限, 上限] */
type Room = readonly [number, number, number];
/** 出撃準備の画面: 入りの動きの間（BRF_ENTRY の終わりまでの MISSION_ART_ENTRY_MS）・その後 */
export const MISSION_ART_ENTRY: Room = [12, 2, 5];
export const MISSION_ART_BRIEF: Room = [12, 2, 10];
export const MISSION_ART_ENTRY_MS = 1000;
/** 任務の中: 見えている陸か運天港のドックがまだの間・ほか（下限があるので、余りの無い端末でも必ず進む） */
export const MISSION_ART_PLAY: readonly [Room, Room] = [[11, 2, 7], [9, 1, 3]];
/** 選択画面: 画面がもう TITLE_BAKE_BUSY_MS 使っていれば休む・同じ任務を見ている時間が TITLE_BAKE_WAIT_MS になってから */
export const TITLE_BAKE: Room = [10, 0, 6];
export const TITLE_BAKE_BUSY_MS = 8;
export const TITLE_BAKE_WAIT_MS = 600;
