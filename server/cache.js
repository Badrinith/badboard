const fs = require('fs');

function statMtime(filePath) {
  try {
    return fs.statSync(filePath).mtimeMs;
  } catch (err) {
    return null;
  }
}

function createFileCache() {
  const store = new Map();

  return {
    get(filePath) {
      const entry = store.get(filePath);
      if (!entry) return undefined;
      const mtime = statMtime(filePath);
      if (mtime === null || mtime !== entry.mtime) return undefined;
      return entry.value;
    },
    set(filePath, value) {
      store.set(filePath, { mtime: statMtime(filePath), value });
    },
  };
}

module.exports = { createFileCache };
