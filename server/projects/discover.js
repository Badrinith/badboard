const fs = require('fs');
const path = require('path');

const PROJECT_MARKERS = [
  'package.json', 'build.gradle', 'build.gradle.kts', 'pubspec.yaml',
  'go.mod', 'Cargo.toml', 'requirements.txt', 'pyproject.toml', 'Package.swift',
];

// Without these, tmp scratchpads and the plugin cache surface as "projects".
const EXCLUDE_FRAGMENTS = ['/tmp/', '/private/tmp/', '/.claude/', '/node_modules/', '/.git/'];

function isExcluded(p) {
  return EXCLUDE_FRAGMENTS.some((frag) => p.includes(frag));
}

function hasGit(dir) {
  try {
    return fs.statSync(path.join(dir, '.git')).isDirectory();
  } catch (err) {
    return false;
  }
}

function hasManifest(dir) {
  for (const m of PROJECT_MARKERS) {
    try {
      if (fs.existsSync(path.join(dir, m))) return true;
    } catch (err) {
      /* unreadable */
    }
  }
  try {
    return fs.readdirSync(dir).some((f) => f.endsWith('.xcodeproj'));
  } catch (err) {
    return false;
  }
}

// Memoised by directory. rootFor is called once per touched path per project
// (~1000 paths x ~5 projects on a real history), and each miss does up to 10
// levels of statSync. Without this the route takes seconds. Paths in a project
// share directories, so the hit rate is very high. Cleared by clearRootCache()
// so tests using fresh tmp dirs can't see stale entries.
const rootCache = new Map();

function clearRootCache() {
  rootCache.clear();
}

function rootFor(filePath, homeDir) {
  let dir;
  try {
    dir = fs.existsSync(filePath) && fs.statSync(filePath).isDirectory() ? filePath : path.dirname(filePath);
  } catch (err) {
    dir = path.dirname(filePath);
  }

  const cacheKey = `${homeDir}::${dir}`;
  if (rootCache.has(cacheKey)) return rootCache.get(cacheKey);
  const resolved = resolveRoot(dir, homeDir);
  rootCache.set(cacheKey, resolved);
  return resolved;
}

function resolveRoot(startDir, homeDir) {
  let dir = startDir;
  let manifestHit = null;
  for (let i = 0; i < 10; i++) {
    if (!dir || dir === '/' || dir === homeDir) break;
    // .git wins: it is the repo root, so nested manifests collapse into it.
    if (hasGit(dir)) return dir;
    if (manifestHit === null && hasManifest(dir)) manifestHit = dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return manifestHit;
}

function discoverProjects(sessions, homeDir) {
  const counts = new Map();
  for (const s of sessions) {
    for (const p of s.filePaths || []) {
      if (isExcluded(p)) continue;
      const root = rootFor(p, homeDir);
      if (!root) continue;
      counts.set(root, (counts.get(root) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([root, edits]) => ({ root, edits }))
    .sort((a, b) => b.edits - a.edits);
}

module.exports = { PROJECT_MARKERS, EXCLUDE_FRAGMENTS, isExcluded, rootFor, discoverProjects, clearRootCache };
