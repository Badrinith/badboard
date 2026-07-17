const fs = require('fs');
const os = require('os');
const path = require('path');
const { clearRootCache } = require('../projects/discover');
const { buildSkillLinks, attachEnrichment } = require('./enrich');

beforeEach(() => clearRootCache());

function tmpHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'skills-home-'));
}

test('buildSkillLinks counts one co-occurrence per session, sorted by weight desc', () => {
  const sessions = [
    { skills: { a: 1, b: 2 } },
    { skills: { a: 3, b: 1, c: 1 } },
    { skills: { c: 1 } },
  ];
  expect(buildSkillLinks(sessions)).toEqual([
    { source: 'a', target: 'b', weight: 2 },
    { source: 'a', target: 'c', weight: 1 },
    { source: 'b', target: 'c', weight: 1 },
  ]);
});

test('buildSkillLinks caps output at maxEdges', () => {
  const sessions = [{ skills: { a: 1, b: 1, c: 1, d: 1 } }]; // 6 pairs
  expect(buildSkillLinks(sessions, 2)).toHaveLength(2);
});

test('attachEnrichment adds family and usedIn from touched-project roots', () => {
  const home = tmpHome();
  const repo = path.join(home, 'repo');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });

  const sessions = [
    { skills: { 'superpowers:brainstorming': 2 }, filePaths: [path.join(repo, 'a.js')] },
    { skills: { 'superpowers:brainstorming': 1 }, filePaths: [] },
  ];
  const catalog = [
    { id: 'superpowers:brainstorming', usageCount: 3 },
    { id: 'init', usageCount: 0 },
  ];

  const enriched = attachEnrichment(catalog, sessions, home);
  const brainstorming = enriched.find((e) => e.id === 'superpowers:brainstorming');
  expect(brainstorming.family).toBe('superpowers');
  expect(brainstorming.usedIn).toEqual(['repo']);

  const init = enriched.find((e) => e.id === 'init');
  expect(init.family).toBe('personal');
  expect(init.usedIn).toEqual([]);
});
