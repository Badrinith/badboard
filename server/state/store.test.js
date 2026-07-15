const fs = require('fs');
const os = require('os');
const path = require('path');

test('writeState persists JSON and readState round-trips; corrupt falls back', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-store-'));
  process.env.DASHBOARD_STATE_OVERRIDE = dir;
  jest.resetModules();
  const { readState, writeState } = require('./store');

  expect(readState('board.json', { columns: {} })).toEqual({ columns: {} });
  writeState('board.json', { columns: { a: 'done' } });
  expect(readState('board.json', {})).toEqual({ columns: { a: 'done' } });

  fs.writeFileSync(path.join(dir, 'board.json'), 'not json{');
  expect(readState('board.json', { safe: true })).toEqual({ safe: true });

  delete process.env.DASHBOARD_STATE_OVERRIDE;
});

test('writeState rejects a name that escapes the state dir', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-store-'));
  process.env.DASHBOARD_STATE_OVERRIDE = dir;
  jest.resetModules();
  const { writeState } = require('./store');

  expect(() => writeState('../evil.json', { x: 1 })).toThrow();

  delete process.env.DASHBOARD_STATE_OVERRIDE;
});
