// 舵の持ち越しと引き継ぎ（v0.13.20。systems/virtual-stick）・盤の一時停止と再開（ui/pad-panel）: 殴り込みで撃って引き継いだ隊は今の針路と速さを保つ・舵輪に触れば終わる・一時停止の後も続く・
// 沈んだ隊の舵を次の隊へ持って行かない。1 回押しの見張りと消火は、一時停止をまたいで続く。
import { describe, expect, it, vi } from 'vitest';
import { createInputState, releaseHeldHelm, type InputState } from '../src/core/input-state';
import { createHudView, type HudView } from '../src/core/hud-view';

const EV = { POINTER_DOWN: 'pointerdown', POINTER_MOVE: 'pointermove', POINTER_UP: 'pointerup', POINTER_UP_OUTSIDE: 'pointerupoutside' };
vi.mock('phaser', () => ({ default: { Math: { Vector2: class { x = 0; y = 0; } }, Input: { Events: EV } } }));
vi.mock('../src/config/game-config', () => ({ GAME_WIDTH: 1304, GAME_HEIGHT: 720, RENDER_SCALE: 1, HUD_MARGIN: 24 }));
/** 盤 1 つの偽物: 押す・離す・取り消すだけ */
interface FakePad { pressed: boolean; heldS: number; on: { down?(x: number, y: number): void; move?(x: number, y: number): void; up?(s: number, c: boolean): void }; press(x: number, y: number): void; lift(s: number): void; cancel(): void; tick(): void; deny(): void }
vi.mock('../src/systems/pad-button', () => ({
  PadButton: class {
    pressed = false;
    heldS = 0;
    constructor(_s: unknown, _b: unknown, _h: unknown, readonly on: FakePad['on']) {}
    press(x: number, y: number): void { this.pressed = true; this.on.down?.(x, y); }
    lift(s: number): void { this.pressed = false; this.on.up?.(s, false); }
    cancel(): void { if (this.pressed) { this.pressed = false; this.on.up?.(0, true); } }
    tick(): void {}
    deny(): void {}
  },
}));
const load = async (...m: string[]): Promise<Record<string, unknown>> => (await import(/* @vite-ignore */ ['..', 'src', ...m].join('/'))) as Record<string, unknown>;

interface Stick { holding: boolean; knobX: number; knobY: number; keepOrder(d: number, s: number): void; holdOrder(): void; update(): void; cancel(): void; restore(): void; dropHold(): void }
async function makeStick(): Promise<{ s: Stick; input: InputState; fire: (e: string, x: number, y: number) => void; clock: { now: number } }> {
  const { VirtualStick } = (await load('systems', 'virtual-stick')) as { VirtualStick: new (s: unknown, i: InputState) => Stick };
  const on: Record<string, (p: unknown, o: unknown[]) => void> = {};
  const clock = { now: 1000 };
  const input = createInputState();
  const s = new VirtualStick({ input: { on: (e: string, f: (p: unknown, o: unknown[]) => void, c: unknown) => { on[e] = f.bind(c); } }, time: clock, cameras: { main: { getWorldPoint: (x: number, y: number) => ({ x, y }) } } }, input);
  return { s, input, clock, fire: (e, x, y) => on[e]!({ id: 1, x, y, isDown: e !== EV.POINTER_UP }, []) };
}

describe('舵の引き継ぎ（keepOrder）', () => {
  it('舵輪に触れるまで、今の針路と速さを命じ続ける（時間では切れない）', async () => {
    const { s, input, fire, clock } = await makeStick();
    s.keepOrder(90, 0.6);
    expect([input.stickActive, input.helmHeld, input.headingDeg, input.speed01, s.holding]).toEqual([true, true, 90, 0.6, true]);
    expect(s.knobX).toBeGreaterThan(174 + 60);
    expect(s.knobY).toBeCloseTo(546);
    clock.now += 60000;
    s.update();
    expect(input.speed01).toBe(0.6);
    fire(EV.POINTER_DOWN, 174, 446); // 台座の上へ
    expect([input.helmHeld, s.holding, input.headingDeg]).toEqual([false, false, 0]);
    fire(EV.POINTER_UP, 174, 446);
    expect([input.stickActive, input.speed01]).toEqual([false, 0]);
  });
  it('止まっている隊は中立のまま・指が乗っていれば何もしない', async () => {
    const { s, input, fire } = await makeStick();
    s.keepOrder(90, 0);
    expect(input.stickActive).toBe(false);
    fire(EV.POINTER_DOWN, 174, 446);
    s.keepOrder(90, 1);
    expect(input.headingDeg).toBe(0);
  });
  it('一時停止をまたいで続く・［切替］の後は戻らない', async () => {
    const { s, input } = await makeStick();
    s.keepOrder(200, 1);
    s.cancel(); // 一時停止
    expect([input.stickActive, input.speed01]).toEqual([false, 0]);
    s.cancel(); // 再開の待ちの間にもう一度止まっても
    s.restore();
    expect([input.stickActive, input.headingDeg, input.speed01]).toEqual([true, 200, 1]);
    s.dropHold();
    s.restore();
    expect(input.stickActive).toBe(false);
  });
  it('乗っている隊が沈んだ時は世界の側が舵を放し、つまみも戻る。指の舵は放さない', async () => {
    const { s, input, fire } = await makeStick();
    s.keepOrder(200, 1);
    releaseHeldHelm(input);
    expect([input.stickActive, input.speed01, Number.isNaN(input.headingDeg)]).toEqual([false, 0, true]);
    s.update();
    expect([s.holding, s.knobX, s.knobY]).toEqual([false, 174, 546]);
    fire(EV.POINTER_DOWN, 174, 446);
    releaseHeldHelm(input);
    expect([input.stickActive, input.headingDeg]).toEqual([true, 0]);
  });
});

interface Panel { torpedo: FakePad; gun: FakePad; fan: FakePad; skills: Record<string, FakePad>; lookoutLatched: boolean; fanTouch: number; takeOver?: () => void; update(dt: number): void; cancel(): void; restore(): void }
async function makePanel(v: Partial<HudView> = {}): Promise<{ p: Panel; input: InputState; view: HudView; picks: number[] }> {
  const { PadPanel } = (await load('ui', 'pad-panel')) as { PadPanel: new (...a: unknown[]) => Panel };
  const input = createInputState();
  const view = Object.assign(createHudView(), { aboard: 4, tubes: 4, torpOk: true }, v);
  const picks: number[] = [];
  const p = new PadPanel({ registry: { get: () => undefined, set: () => undefined } }, input, { torpedo: true, gun: true, fan: { index: 1, select: (i: number) => picks.push(i) }, skills: { smoke: true, lookout: true, douse: true } }, { spacingDeg: 4, holdStartS: 0.35, countStepS: 0.4 }, view, () => undefined);
  return { p, input, view, picks };
}

describe('右の盤: 一時停止と再開・扇・引き継ぎ', () => {
  it('1 回押しの見張りと消火は再開の後に続き、指で押していただけの見張りは続かない', async () => {
    const { p, input, view } = await makePanel({ fire: true });
    p.skills['lookout']!.press(0, 0);
    p.skills['lookout']!.lift(0.1);
    p.skills['douse']!.press(0, 0);
    p.skills['douse']!.lift(0.1);
    expect([input.lookout, input.extinguishHeld]).toEqual([true, true]);
    p.cancel();
    input.lookout = input.extinguishHeld = false; // resetInput
    p.cancel(); // 再開の待ちの間にもう一度
    p.restore();
    expect([input.lookout, input.extinguishHeld, p.lookoutLatched]).toEqual([true, true, true]);
    view.fire = false;
    p.update(1 / 60);
    expect(input.extinguishHeld).toBe(false);
    p.cancel();
    input.lookout = false;
    p.restore();
    expect([input.lookout, input.extinguishHeld]).toEqual([true, false]);
    p.skills['lookout']!.press(0, 0);
    p.skills['lookout']!.lift(0.1); // もう一度押して切る
    p.skills['lookout']!.press(0, 0);
    p.cancel();
    p.restore();
    expect(input.lookout).toBe(false);
  });
  it('扇: 触った 1 つ・外へ滑らせて離せば替えない・取り上げられても替えない', async () => {
    const { p, picks } = await makePanel();
    p.fan.press(1304 - 88 - 40, 662);
    expect(p.fanTouch).toBe(0);
    p.fan.lift(0.1);
    p.fan.press(1304 - 88 + 40, 662);
    p.fan.on.move!(1304 - 88 + 10, 664); // 板の上なら、触り始めた 1 つのまま
    p.fan.lift(0.1);
    p.fan.press(1304 - 88, 662);
    p.fan.on.move!(1304 - 88, 560);
    expect(p.fanTouch).toBe(-1);
    p.fan.lift(0.1);
    p.fan.press(1304 - 88, 662);
    p.fan.cancel();
    expect([picks, p.fanTouch]).toEqual([[0, 2], -1]);
  });
  it('撃つ・機銃を押す時だけ舵を引き継ぐ（滑らせて取り消した押し・0 本の押しは引き継がない）', async () => {
    const { p, view } = await makePanel();
    let n = 0;
    p.takeOver = () => { n++; };
    p.torpedo.press(1216, 560);
    p.torpedo.on.move!(1000, 560);
    p.torpedo.lift(0.1);
    expect(n).toBe(0);
    p.torpedo.press(1216, 560);
    p.torpedo.lift(0.1);
    p.gun.press(0, 0);
    p.gun.lift(0.1);
    expect(n).toBe(2);
    view.aboard = 0;
    p.torpedo.press(1216, 560);
    p.torpedo.lift(0.1);
    expect(n).toBe(2);
  });
});
