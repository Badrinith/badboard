const os = require('os');
const path = require('path');

const STATE_DIR = process.env.DASHBOARD_STATE_OVERRIDE || path.join(os.homedir(), '.claude-dashboard');

function stateFile(name) {
  return path.join(STATE_DIR, name);
}

function isInsideStateDir(absPath) {
  const resolved = path.resolve(absPath);
  const root = path.resolve(STATE_DIR);
  return resolved === root || resolved.startsWith(root + path.sep);
}

module.exports = { STATE_DIR, stateFile, isInsideStateDir };
