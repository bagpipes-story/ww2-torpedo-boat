// v0.11.0 S0（英語版の網 L2）: data/*.json の 9 つは英語版を作る間 1 バイトも変えない（英語は src/i18n の表に置く。data に *_en の鍵を足すと
// Boot の検査と tests/enemy-capital の sha が落ち、任務の世界の設定も言語で変わってしまう）。v0.11.0 の後に data を変える版はここの sha を書き換える。
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SHA: Record<string, string> = {
  'boats.json': '96987ee8ca7cf055e26e51113bef5dd88c3aa2f317f347df3a7d5dec18699ef6',
  'enemies.json': '579647efdee61e35abcb705d58a10d2a14c6199e718ed1864bdf67daae5d75e7', // v0.13.1 S2: 米の改装の 4 艦（クリーブランド級・ニューオーリンズ級・ノースカロライナ級・カーチス）。v0.13.1 IP1: 重巡をバルチモア級に。v0.13.1 IP5: カーチスの砲の source の文（友軍艦が尽きた後に撃つ）
  'hit_rate_model.json': '07778d9c666f1f54fa2cc2f62c96583e5b91af47648d1b9554dd04230cb68dd4',
  'missions_seed.json': 'fb292caa06c5592fba73720ed8dbee011a4a96fbbf4a381889248e1132dcb931',
  'raid.json': '61f07e07c9a58a3a23a0ef7a7ad13e259f4143a0d42b85e775548de2f1bb1ac7', // v0.13.0 IP2: 駆逐艦 4 番艦（destroyers_max 4・出発点）。v0.13.1 S2: 改装の段 allies.refits。v0.13.1 IP1: 軽巡と重巡の魚雷・母艦の遠巻きの輪・縁の余白・旗艦への砲撃の換算 0.6。v0.13.1 IP2: 巡洋艦の魚雷 0・輪 4,800 m・ブラックキャットの爆弾。v0.13.1 IP4: ブラックキャットの帰投 rtb_out_m・水上機母艦の遠巻きの動き allies.refits.av の standoff_*・repel_*・lead_m・hold_speed_factor（見直し: とどまる時に艦が近ければ離れるか止まる・出発の向きの文）。v0.13.1 IP4-4: 開戦 6 秒は艦が撃たない enemy.open_fire_s（ユーザーの決め）・3 面と 4 面の旗艦の沈む本数 7・23。v0.13.1 IP4-4b: 8 面の旗艦の沈む本数 10 と open_fire_s の文。v0.13.1 IP5: 水上機母艦は友軍の後ろに着いていく allies.refits.av の follow_*・threat_margin_m・lookahead_s・samples・replan_s・rings・ring_*・escape_m・hysteresis_m・corner_*・arrive_m・slow_m・unsafe_follow_weight・turn_speed_factor（IP4 の standoff_*・repel_*・lead_m・hold_speed_factor を替えた）と source の文。v0.13.1 IP5b: 水上機母艦は友軍のすぐ後ろ（ユーザーの決め U-A27）＝leash_m 1,500 を足し、follow_m 3,000・follow_side_deg 60・unsafe_follow_weight 0.5 と source の文。v0.13.1 IP7-2a: 艦の傷みの効き damage（中破・大破の境と、敵の艦・味方の艦の速さと砲の発射の速さの倍率。仕組みだけの段＝8 つとも 1）。v0.13.1 IP7-2b: damage を設計の値に（中破 速力 0.8・砲 0.7／大破 0.65・0.4）・帯の較正（旗艦の沈む本数 1 面 13・2 面 12・3 面 8・5 面 18・4 面の夜明けまで 111 秒）。v0.13.1 IP7-2d（見直し）: 5 面の旗艦の沈む本数 18 → 17（6 面との差が誤差の内だった）と source の文（4 面の夜明けまでの秒の頭の句を 111 秒に・V-G11 の落ち着く遅れの検査と設計の既定）。v0.13.9: 艦級ごとの追加装備の値 allies.fittings（買っていない値と規則の値だけ。無閃光火薬の flashless_length_gain 1.4＝受ける敵弾が説明の割合になるように測った）。v0.13.14: 波状攻撃の縦深の波 doctrines.waves と、自動が波状攻撃を選ぶ条件 doctrines.auto の waves_*。v0.13.20 IP1: 海の幅 12 → 16 km と出発点（ユーザーの言葉「殴り込みの戦闘マップ自体正方形ですが、左右伸ばしてもよいのでは？」）。v0.14.0: sim.gear を殴り込みの魚雷艇の補強の id に（帯の夜は同じ）・買っていない夜のロケット弾の値 player.rockets・同じ v0.14.0: player.rockets の撃つ規則の値
  'risk_events.json': '8a713b728e3538d5acd4455398b27ade24ff443d5b1a2184df92518c13a5f70f',
  'scoring.json': 'a590b4de7bf7d9511bd4e79e758153788b1e844a684a7e4143fbbb032f63f734',
  'store.json': '076e5988441efef1e96983b1cfcea783079f089448106ffaefe569b883d8262d', // v0.13.0 IP1・IP2。v0.13.1 S2: 改装の 16 品。v0.13.1 IP1: 改装の値段（重巡 28,000・戦艦 45,000・母艦 35,000）と説明。v0.13.1 IP2: 改装の値段 重巡 25,000・戦艦 42,000・母艦 30,000（ユーザーの決め）。v0.13.1 IP3: 駆逐艦の補強に tier・艦級の補強 34 品（ユーザーの決め U-A22・U-A23）。v0.13.1 IP3-3: 艦級の補強の較正（値段・軽巡と重巡と戦艦の応急修理 1 段 0.2 倍・射撃レーダー 0.92・0.86・0.8）。v0.13.1 IP3-3b: 水上機母艦の応急修理の九三式の本数（ユーザーの決め U-A25）・夜の点の注（U-A24）・艦級の補強の値段を艦級の順に。v0.13.1 IP5: 水上機母艦の改装の desc_ja（友軍の後ろを離れて着いていき、友軍艦が尽きれば 5 インチ砲で撃ちに行く）。v0.13.9: 艦級ごとの追加装備 15 品（44 段。ユーザーの要望「…追加装備を各３つ足してそれぞれ５つの追加装備があるように」）。v0.13.10: 増設燃料タンクの説明から「艇の満タンは超えない」を消した（ユーザーの言葉）。v0.14.0: 殴り込みの魚雷艇の補強 15 品（allies の tier pt。ユーザーの要望「シナリオと殴り込みは別にしましょう…」）と時代の表 raid_eras・同じ v0.14.0: ロケット弾の止まる秒 4・5・6 と説明
  'torpedoes.json': '3b992bf095a8bda796724f393627c23c84ae4bdc5885d33578fd0cd94f56233b',
};

describe('data/*.json のバイト（v0.11.0 S0・L2）', () => {
  it('data の file は 9 つで、どれも 2a7ce73（v0.10.4）と同じバイト（store.json と raid.json は v0.13.0 IP1・IP2、enemies.json・raid.json・store.json は v0.13.1 S2・IP1・IP5・IP5b・raid.json は IP7-2a・IP7-2b、raid.json・store.json は v0.13.9、raid.json は v0.13.14・v0.13.20 IP1、raid.json・store.json は v0.14.0）', () => {
    expect(readdirSync('data').filter((f) => f.endsWith('.json')).sort()).toEqual(Object.keys(SHA).sort());
    for (const [f, sha] of Object.entries(SHA)) expect(createHash('sha256').update(readFileSync(`data/${f}`)).digest('hex'), f).toBe(sha);
  });
});
