const path = require('path');

test('stateFile joins onto STATE_DIR and isInsideStateDir guards escapes', () => {
  process.env.DASHBOARD_STATE_OVERRIDE = '/tmp/dash-state';
  jest.resetModules();
  const { STATE_DIR, stateFile, isInsideStateDir } = require('./statePaths');

  expect(STATE_DIR).toBe('/tmp/dash-state');
  expect(stateFile('board.json')).toBe(path.join('/tmp/dash-state', 'board.json'));
  expect(isInsideStateDir(path.join('/tmp/dash-state', 'board.json'))).toBe(true);
  expect(isInsideStateDir('/tmp/dash-state/../evil.json')).toBe(false);
  expect(isInsideStateDir('/etc/passwd')).toBe(false);

  delete process.env.DASHBOARD_STATE_OVERRIDE;
});
