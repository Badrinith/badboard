const fs = require('fs');
const os = require('os');
const path = require('path');

beforeEach(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-cfg-'));
  process.env.DASHBOARD_STATE_OVERRIDE = dir;
  jest.resetModules();
});
afterEach(() => { delete process.env.DASHBOARD_STATE_OVERRIDE; });

test('loadConfig returns defaults with all features on', () => {
  const { loadConfig } = require('./config');
  const cfg = loadConfig();
  expect(cfg.features.board).toBe(true);
  expect(cfg.features.skills).toBe(true);
  expect(cfg.accent).toBe('#F5B33F');
  expect(cfg.motion).toBe('full');
});

test('saveConfig merges a patch and persists it', () => {
  const { saveConfig, loadConfig } = require('./config');
  saveConfig({ features: { board: false }, motion: 'off' });
  const cfg = loadConfig();
  expect(cfg.features.board).toBe(false);
  expect(cfg.features.insights).toBe(true); // untouched default preserved
  expect(cfg.motion).toBe('off');
});

test('isFeatureEnabled reflects saved config', () => {
  const { saveConfig, isFeatureEnabled } = require('./config');
  saveConfig({ features: { board: false } });
  expect(isFeatureEnabled('board')).toBe(false);
  expect(isFeatureEnabled('projects')).toBe(true);
});

test('saveConfig ignores __proto__ patch keys and does not pollute Object.prototype', () => {
  const { saveConfig, loadConfig } = require('./config');
  const patch = JSON.parse('{"__proto__": {"polluted": true}, "motion": "reduced"}');
  const merged = saveConfig(patch);

  expect({}.polluted).toBeUndefined();
  expect(Object.prototype.polluted).toBeUndefined();
  expect(merged.polluted).toBeUndefined();
  // legitimate keys in the same patch still merge normally
  expect(merged.motion).toBe('reduced');
  expect(loadConfig().motion).toBe('reduced');
});
