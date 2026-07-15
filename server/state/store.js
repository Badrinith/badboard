const fs = require('fs');
const path = require('path');
const { STATE_DIR, stateFile, isInsideStateDir } = require('../lib/statePaths');

function readState(name, fallback) {
  try {
    const raw = fs.readFileSync(stateFile(name), 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    return fallback;
  }
}

function writeState(name, value) {
  const target = stateFile(name);
  if (!isInsideStateDir(target)) {
    throw new Error(`Refusing to write outside state dir: ${name}`);
  }
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(target, JSON.stringify(value, null, 2));
}

module.exports = { readState, writeState };
