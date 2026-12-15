/** Level 0 Dot tip cards (DR-151, J38) and the Sneak Shot card (DR-152): order and timing. */
import { describe, expect, it } from 'vitest';
import { DotTipQueue, TIP, TIPS_BY_TURN } from '../src/hud/dotTipQueue.ts';

describe('Dot tip cards (DR-151)', () => {
  it('turn 1 teaches move, aim, power, fire; turn 2 hop, Dewdrop; turn 3 wind, Pollen', () => {
    expect(TIPS_BY_TURN).toEqual({
      1: ['move', 'aim', 'power', 'fire'],
      2: ['hop', 'dewdrop'],
      3: ['wind', 'pollen'],
    });
  });

  it('one card at a time: the taught action closes it, the next comes 400 ms later', () => {
    const q = new DotTipQueue();
    q.turnStarted(1);
    expect(q.update(0)).toEqual({ id: 'move', mode: 'open' });
    q.input('walk', 1000);
    expect(q.update(1000)).toBeNull();
    expect(q.update(1000 + TIP.gapMs - 1)).toBeNull();
    expect(q.update(1000 + TIP.gapMs)).toEqual({ id: 'aim', mode: 'open' });
  });

  it('another input collapses it to the bubble; a tap reopens it for 8 s; 8 s alone collapses', () => {
    const q = new DotTipQueue();
    q.turnStarted(2);
    q.update(0);
    q.input('aim', 100);
    expect(q.view()).toEqual({ id: 'hop', mode: 'bubble' });
    q.tap(200);
    expect(q.view()).toEqual({ id: 'hop', mode: 'open' });
    expect(q.update(200 + TIP.openMs - 1)?.mode).toBe('open');
    // At 8 s it collapses; after the gap the next card replaces the bubble.
    expect(q.update(200 + TIP.openMs)).toEqual({ id: 'hop', mode: 'bubble' });
    expect(q.update(200 + TIP.openMs + TIP.gapMs)).toEqual({ id: 'dewdrop', mode: 'open' });
  });

  it('a tap on an open card closes it; a turn never repeats its cards', () => {
    const q = new DotTipQueue();
    q.turnStarted(3);
    q.update(0);
    q.tap(10);
    expect(q.update(10 + TIP.gapMs)).toEqual({ id: 'pollen', mode: 'open' });
    q.turnStarted(3);
    q.tap(20);
    expect(q.update(10_000)).toBeNull();
  });

  it('the Sneak Shot card jumps the queue and collapses 1.5 s after its entrance (DR-152)', () => {
    const q = new DotTipQueue();
    q.turnStarted(3);
    q.sneakOffered();
    expect(q.update(0)).toEqual({ id: 'sneak', mode: 'open' });
    // Its taught action does not exist: inputs collapse it, never close it.
    expect(q.update(TIP.enterMs + TIP.sneakHoldMs - 1)?.mode).toBe('open');
    expect(q.update(TIP.enterMs + TIP.sneakHoldMs)).toEqual({ id: 'sneak', mode: 'bubble' });
    q.sneakOffered();
    expect(q.update(TIP.enterMs + TIP.sneakHoldMs + TIP.gapMs)?.id).toBe('wind');
  });
});
