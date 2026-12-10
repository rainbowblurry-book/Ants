/**
 * Review findings L-1 and L-2 (stage 6 code review, reproduced):
 *  - L-2: while a walk is held, the active ant still gets the water and
 *    void rules (DR-026), and the plain ant tick when the walk moves nothing.
 *  - L-1: the bot's walk simulation knows the sudden-death dew line (DR-044).
 */
import { describe, expect, it } from 'vitest';
import { simulateWalk } from '../src/ai/solver.ts';
import { Match } from '../src/sim/match.ts';
import { createAnt } from '../src/sim/movement.ts';
import { Material, TerrainGrid } from '../src/sim/terrain.ts';
import { CALM } from '../src/sim/wind.ts';

function toAim(m: Match): void {
  for (let g = 0; m.phase !== 'aim' && g < 10_000; g++) m.step();
}

describe('held walk keeps the ant rules (L-2)', () => {
  it('an ant that walks into a pool and keeps holding the key still swims back', () => {
    const g = new TerrainGrid(960, 540, 'water');
    g.fillRect(0, 386, 960, 154, Material.SOIL);
    g.fillRect(300, 380, 400, 6, Material.WATER);
    g.fillRect(0, 380, 300, 6, Material.SOIL);
    const ants = [createAnt(0, 0, 250, 380, 1), createAnt(1, 1, 900, 380, -1)];
    const m = new Match({
      seed: 1,
      levelId: 't',
      terrain: g,
      wind: CALM,
      ants,
      rules: { firstTeam: 0, turnTicks: 3000 },
    });
    toAim(m);
    const a = m.ants[0];
    if (!a) throw new Error('no ant');
    m.push({ kind: 'walk', dir: 1 });
    for (let i = 0; i < 150; i++) m.step();
    expect(a.skipNextTurn).toBe(true);
  });

  it('an ant holding a walk with no budget left falls when its ground is removed', () => {
    const g = new TerrainGrid(960, 540, 'void');
    g.fillRect(0, 400, 960, 140, Material.SOIL);
    const ants = [createAnt(0, 0, 200, 400, 1), createAnt(1, 1, 800, 400, -1)];
    const m = new Match({
      seed: 1,
      levelId: 't',
      terrain: g,
      wind: CALM,
      ants,
      rules: { firstTeam: 0, turnTicks: 3000 },
    });
    toAim(m);
    const a = m.ants[0];
    if (!a) throw new Error('no ant');
    a.budget = 0;
    m.push({ kind: 'walk', dir: 1 });
    m.step();
    g.erase(a.x, a.y + 10, 30);
    for (let i = 0; i < 5; i++) m.step();
    expect(a.state).toBe('air');
  });
});

describe('bot walk simulation and the dew line (L-1)', () => {
  it('rejects a stride that ends below the dew line', () => {
    const g = new TerrainGrid(960, 540, 'void');
    for (let x = 0; x < 960; x++) {
      const top = x >= 500 ? 400 : Math.min(470, 400 + Math.floor((500 - x) / 2));
      g.fillRect(x, top, 1, 540 - top, Material.SOIL);
    }
    const ants = [createAnt(0, 0, 150, 470, 1), createAnt(1, 1, 520, 400, -1)];
    const m = new Match({
      seed: 1,
      levelId: 't',
      terrain: g,
      wind: CALM,
      ants,
      rules: { firstTeam: 1, turnTicks: 3000 },
    });
    m.turns.dewRise = 130; // dew line at y 410
    toAim(m);
    const me = m.ants[1];
    if (!me) throw new Error('no ant');
    // Without the line the stride is fine; with it, the stride is refused.
    expect(simulateWalk(m.terrain, me, -1, 40)).not.toBeNull();
    expect(simulateWalk(m.terrain, me, -1, 40, m.turns.dewY)).toBeNull();
  });
});
