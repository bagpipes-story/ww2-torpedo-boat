// v0.11.0 S0（英語版の網 L2）: data/*.json の 9 つは英語版を作る間 1 バイトも変えない（英語は src/i18n の表に置く。data に *_en の鍵を足すと
// Boot の検査と tests/enemy-capital の sha が落ち、任務の世界の設定も言語で変わってしまう）。v0.11.0 の後に data を変える版はここの sha を書き換える。
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SHA: Record<string, string> = {
  'boats.json': '96987ee8ca7cf055e26e51113bef5dd88c3aa2f317f347df3a7d5dec18699ef6',
  'enemies.json': '64de270fd9115497d1ae7b9c33aefca905c95dac0824feec1615b200be0dc6a3',
  'hit_rate_model.json': '07778d9c666f1f54fa2cc2f62c96583e5b91af47648d1b9554dd04230cb68dd4',
  'missions_seed.json': 'fb292caa06c5592fba73720ed8dbee011a4a96fbbf4a381889248e1132dcb931',
  'raid.json': '7d267de8c71b242e1f4a009d457ece4716c92763935e70b42fae2bce082a316c', // v0.13.0 IP2: 駆逐艦 4 番艦（destroyers_max 4・出発点）
  'risk_events.json': '8a713b728e3538d5acd4455398b27ade24ff443d5b1a2184df92518c13a5f70f',
  'scoring.json': 'a590b4de7bf7d9511bd4e79e758153788b1e844a684a7e4143fbbb032f63f734',
  'store.json': 'e65155b14162e90d14b43913f569b20051aaaf2de2638a82b39687c1dbc59454', // v0.13.0 IP1・IP2
  'torpedoes.json': '3b992bf095a8bda796724f393627c23c84ae4bdc5885d33578fd0cd94f56233b',
};

describe('data/*.json のバイト（v0.11.0 S0・L2）', () => {
  it('data の file は 9 つで、どれも 2a7ce73（v0.10.4）と同じバイト（store.json と raid.json だけ v0.13.0 IP1・IP2）', () => {
    expect(readdirSync('data').filter((f) => f.endsWith('.json')).sort()).toEqual(Object.keys(SHA).sort());
    for (const [f, sha] of Object.entries(SHA)) expect(createHash('sha256').update(readFileSync(`data/${f}`)).digest('hex'), f).toBe(sha);
  });
});
