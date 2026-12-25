// ストアの殴り込みのタブのドック（v0.13.1 S1。ユーザーの要望「スロットの見た目はドック風にしてください」・「友軍艦をストアで育てていく体験」）の日本語の語。編成の画面（scenes/raid-menu-scene）と
// 殴り込みの HUD（ui/raid-lines）も艦級の名を読む。v0.13.8 で置き方は config/store-port-config、岸壁と渠の絵は assets/store-port-paint に作り直した（前の 1 枚の絵の寸法と色はやめた）。
// 何も import しない（tests が node で読む）。英語は i18n/en/store の DOCK_EN。

export const DOCK_NAME_JA = (n: number): string => `第 ${n} ドック`;
export const DOCK_CLASS_JA = { dd: '駆逐艦', cl: '軽巡', ca: '重巡', bb: '戦艦', av: '水上機母艦' } as const;
export const DOCK_EMPTY_JA = '未配備';
export const DOCK_DEPLOYED_JA = '配備済み';
export const DOCK_DEPLOY_JA = '配備する';
export const DOCK_CONFIRM_JA = '本当に配備';
export const DOCK_OWNED_SUB_JA = '編成の画面で選べる';
export const DOCK_WHERE_JA = '使う所: 殴り込み（編成の画面でドックを選んで出す）';
/** 段ごとの働き（ユーザーの決め U-A19・U-A20。船体・主砲・魚雷・機の数は説明の列の数の升＝ui/store-raid-info） */
export const DOCK_ROLE_JA = {
  dd: '自動で動き、照らされた敵の駆逐艦を砲で撃つ。',
  cl: '敵の駆逐艦・軽巡・水上機母艦を砲で撃つ。魚雷なし。',
  ca: '巡洋艦まで砲で撃つ（旗艦が重巡の面は旗艦にも）。魚雷なし。',
  bb: '戦艦と旗艦まで砲で撃ち、旗艦への命中は沈むまでの魚雷の本数を削る。',
  av: '友軍の後ろを離れて着いていき（友軍艦が尽きれば砲で撃ちに行く）、 ブラックキャットが照明弾と爆弾で敵の見張りを引きつけ、 味方の艦の砲を観測する。',
} as const;
export const DOCK_REFITTED_JA = '改装済み';
export const dockRefitTitleJa = (cls: string): string => `${cls}へ改装`;
/** 2 回押しの 1 回目（艦の名を入れる＝最終段の 2 つは同じボタンで選び分ける。v0.13.7）と、替えられない最終段の 2 行目 */
export const dockRefitConfirmJa = (cls: string): string => `本当に${cls}へ改装`;
export const DOCK_FINAL_SUB_JA = '後で替えられない ・ もう一度押す';
/** ドックの行の状態: 改装の値段・2 つの改装のどちらも選んでいない重巡のドック（安い方の値段） */
export const dockRefitStateJa = (price: string): string => `改装 ${price} 点`;
export const dockRefitFromJa = (price: string): string => `改装 ${price} 点〜`;
/**
 * v0.13.1 IP4-1（ユーザーの要望「特定のドッグを選択中に左側の駆逐艦〜水上機母艦までのボタンのうち、購入済みの艦種を選んだ場合はその艦種にチェンジできるようにしてください」）:
 * 替える時の主ボタン（「駆逐艦にする」・「第 1 ドック ・ 無料」）（替えられる艦は改装の道の札「無料で替える」）
 */
export const dockSwitchTitleJa = (cls: string): string => `${cls}にする`;
export const dockSwitchSubJa = (n: number): string => `${DOCK_NAME_JA(n)} ・ 無料`;
