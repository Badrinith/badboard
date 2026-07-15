const fs = require('fs');
const os = require('os');
const path = require('path');
const { assembleBoard } = require('./assemble');

test('assembleBoard reads memory + project docs into four columns', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
  fs.mkdirSync(path.join(home, 'projects', 'proj', 'memory'), { recursive: true });
  fs.writeFileSync(
    path.join(home, 'projects', 'proj', 'memory', 'm.md'),
    '# Checklist\n## 🔴 Blocking\n- No signing config\n'
  );
  const projRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'MyApp-'));
  fs.writeFileSync(path.join(projRoot, 'TODO.md'), '# TODO\n- [ ] ship it\n');

  const board = assembleBoard({
    claudeHome: home,
    sessions: [{ projectDir: projRoot }],
    overrides: {},
    now: new Date('2026-07-15T00:00:00Z').getTime(),
    scanOptOut: [],
  });

  expect(board.columns.next.some((c) => c.title.includes('No signing config'))).toBe(true);
  expect(board.columns.backlog.some((c) => c.title === 'ship it')).toBe(true);
  expect(board.counts.next).toBeGreaterThanOrEqual(1);
});
