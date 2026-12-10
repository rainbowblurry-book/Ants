/**
 * OVR-025: CI runs one e2e job per Playwright project. The workflow matrix
 * must list exactly the projects in playwright.config.ts, or a viewport
 * silently drops out of CI (review T-12).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import config from '../playwright.config.ts';

const workflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');

/** The `project: [...]` list of the e2e job's matrix. */
function matrixProjects(yml: string): string[] {
  const job = yml.slice(yml.indexOf('\n  e2e:'));
  const m = /\n\s+matrix:\s*\n\s+project:\s*\[([^\]]*)\]/.exec(job);
  if (!m) throw new Error('deploy.yml: no e2e matrix.project list');
  return (m[1] as string)
    .split(',')
    .map((s) => s.trim().replace(/^["']|["']$/g, ''))
    .filter((s) => s.length > 0);
}

describe('CI e2e matrix (OVR-025)', () => {
  it('lists exactly the Playwright projects, each once', () => {
    const projects = (config.projects ?? []).map((p) => p.name);
    expect(projects.length).toBeGreaterThan(0);
    const matrix = matrixProjects(workflow);
    expect(new Set(matrix).size).toBe(matrix.length);
    expect([...matrix].sort()).toEqual([...projects].sort());
  });

  it('each e2e job runs its own project', () => {
    expect(workflow).toMatch(/npm run e2e -- --project=\$\{\{ matrix\.project \}\}/);
  });
});
