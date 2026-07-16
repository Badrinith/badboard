const fs = require('fs');
const os = require('os');
const path = require('path');
const { memoryAndPlanFiles, projectRootsFromSessions } = require('./sources');

test('memoryAndPlanFiles finds memory and plan markdown', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
  fs.mkdirSync(path.join(home, 'projects', 'proj', 'memory'), { recursive: true });
  fs.writeFileSync(path.join(home, 'projects', 'proj', 'memory', 'a.md'), '# a');
  fs.mkdirSync(path.join(home, 'plans'), { recursive: true });
  fs.writeFileSync(path.join(home, 'plans', 'p.md'), '# p');

  const found = memoryAndPlanFiles(home).map((f) => path.basename(f)).sort();
  expect(found).toEqual(['a.md', 'p.md']);
});

test('memoryAndPlanFiles excludes MEMORY.md index but keeps other memory files', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
  fs.mkdirSync(path.join(home, 'projects', 'proj', 'memory'), { recursive: true });
  fs.writeFileSync(path.join(home, 'projects', 'proj', 'memory', 'MEMORY.md'), '# index');
  fs.writeFileSync(path.join(home, 'projects', 'proj', 'memory', 'project_foo.md'), '# foo');

  const found = memoryAndPlanFiles(home).map((f) => path.basename(f)).sort();
  expect(found).toEqual(['project_foo.md']);
});

test('projectRootsFromSessions returns unique existing dirs', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proj-'));
  const sessions = [
    { projectDir: dir }, { projectDir: dir }, { projectDir: '/nope/missing' },
  ];
  expect(projectRootsFromSessions(sessions)).toEqual([dir]);
});
