const fs = require('fs');
const os = require('os');
const path = require('path');
const { countIdeas, countAutomations } = require('./inventory');

function home() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
}

test('countIdeas counts plans and memory specs, skipping the MEMORY.md index', () => {
  const h = home();
  fs.mkdirSync(path.join(h, 'plans'), { recursive: true });
  fs.writeFileSync(path.join(h, 'plans', 'a.md'), '#');
  fs.writeFileSync(path.join(h, 'plans', 'b.md'), '#');
  fs.mkdirSync(path.join(h, 'projects', 'p', 'memory'), { recursive: true });
  fs.writeFileSync(path.join(h, 'projects', 'p', 'memory', 'MEMORY.md'), '#');
  fs.writeFileSync(path.join(h, 'projects', 'p', 'memory', 'project_x.md'), '#');

  expect(countIdeas(h)).toEqual({ plans: 2, specs: 1, total: 3 });
});

test('countAutomations counts hook entries and task files', () => {
  const h = home();
  fs.writeFileSync(
    path.join(h, 'settings.json'),
    JSON.stringify({ hooks: { SessionStart: [{ a: 1 }, { b: 2 }], Stop: [{ c: 3 }] } })
  );
  fs.mkdirSync(path.join(h, 'tasks'), { recursive: true });
  fs.writeFileSync(path.join(h, 'tasks', 't1.json'), '{}');

  expect(countAutomations(h)).toEqual({ hooks: 3, tasks: 1, total: 4 });
});

test('both return zeroes on a bare home and never throw', () => {
  const h = home();
  expect(countIdeas(h)).toEqual({ plans: 0, specs: 0, total: 0 });
  expect(countAutomations(h)).toEqual({ hooks: 0, tasks: 0, total: 0 });
});

test('countAutomations survives a corrupt settings file', () => {
  const h = home();
  fs.writeFileSync(path.join(h, 'settings.json'), 'not json{');
  expect(countAutomations(h)).toEqual({ hooks: 0, tasks: 0, total: 0 });
});
