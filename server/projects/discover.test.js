const fs = require('fs');
const os = require('os');
const path = require('path');
const { rootFor, discoverProjects, isExcluded, clearRootCache } = require('./discover');

// rootFor memoises by directory; each test builds a fresh tmp tree.
beforeEach(() => clearRootCache());

function tmpHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'disc-home-'));
}

test('rootFor prefers .git over a nested manifest, collapsing subprojects', () => {
  const home = tmpHome();
  const repo = path.join(home, 'repo');
  const sub = path.join(repo, 'frontend');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
  fs.mkdirSync(sub, { recursive: true });
  fs.writeFileSync(path.join(repo, 'package.json'), '{}');
  fs.writeFileSync(path.join(sub, 'package.json'), '{}');

  // a file inside the sub-package still resolves to the OUTER repo root
  expect(rootFor(path.join(sub, 'src', 'a.js'), home)).toBe(repo);
});

test('rootFor finds a .git-only directory with no manifest', () => {
  const home = tmpHome();
  const repo = path.join(home, 'swiftapp');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'Sources'), { recursive: true });
  expect(rootFor(path.join(repo, 'Sources', 'main.swift'), home)).toBe(repo);
});

test('rootFor falls back to the nearest manifest when there is no .git', () => {
  const home = tmpHome();
  const proj = path.join(home, 'plain');
  fs.mkdirSync(path.join(proj, 'lib'), { recursive: true });
  fs.writeFileSync(path.join(proj, 'pubspec.yaml'), '');
  expect(rootFor(path.join(proj, 'lib', 'x.dart'), home)).toBe(proj);
});

test('rootFor returns null when nothing matches and never escapes home', () => {
  const home = tmpHome();
  const loose = path.join(home, 'notes');
  fs.mkdirSync(loose, { recursive: true });
  expect(rootFor(path.join(loose, 'a.txt'), home)).toBeNull();
});

test('isExcluded rejects tmp scratchpads and the claude home', () => {
  expect(isExcluded('/private/tmp/x/scratchpad/a.md')).toBe(true);
  expect(isExcluded('/Users/x/.claude/plugins/cache/y/z.md')).toBe(true);
  expect(isExcluded('/Users/x/repo/node_modules/p/i.js')).toBe(true);
  expect(isExcluded('/Users/x/repo/src/a.js')).toBe(false);
});

test('discoverProjects groups by root, counts edits, sorts desc, drops excluded', () => {
  const home = tmpHome();
  const a = path.join(home, 'a');
  const b = path.join(home, 'b');
  fs.mkdirSync(path.join(a, '.git'), { recursive: true });
  fs.mkdirSync(path.join(b, '.git'), { recursive: true });

  const sessions = [
    { filePaths: [path.join(a, 'x.js'), path.join(a, 'y.js'), '/private/tmp/s/scratchpad/n.md'] },
    { filePaths: [path.join(a, 'x.js'), path.join(b, 'z.js')] },
  ];
  expect(discoverProjects(sessions, home)).toEqual([
    { root: a, edits: 3 },
    { root: b, edits: 1 },
  ]);
});
