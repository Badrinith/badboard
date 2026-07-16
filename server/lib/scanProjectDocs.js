const fs = require('fs');
const path = require('path');

const SKIP_DIRS = new Set(['node_modules', '.git', 'build', 'dist', '.next', 'Pods', '.gradle', 'DerivedData']);
const SKIP_FILES = new Set(['changelog.md', 'history.md', 'changes.md', 'releases.md']);

function scanProjectDocs(roots, opts = {}) {
  const maxDepth = opts.maxDepth ?? 3;
  const maxBytes = opts.maxBytes ?? 512 * 1024;
  const results = [];

  for (const root of roots) {
    if (!root || !fs.existsSync(root)) continue;
    const absRoot = path.resolve(root);
    walk(absRoot, absRoot, 0);
  }
  return results;

  function walk(dir, root, depth) {
    if (depth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name) || e.name.startsWith('.')) continue;
        walk(full, root, depth + 1);
      } else if (e.isFile() && e.name.endsWith('.md') && !SKIP_FILES.has(e.name.toLowerCase())) {
        try {
          if (fs.statSync(full).size <= maxBytes) results.push({ file: full, root });
        } catch (err) {
          /* skip unreadable */
        }
      }
    }
  }
}

module.exports = { scanProjectDocs, SKIP_DIRS, SKIP_FILES };
