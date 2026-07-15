const fs = require('fs');
const path = require('path');

function listMd(dir) {
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => path.join(dir, f));
  } catch (err) {
    return [];
  }
}

function memoryAndPlanFiles(claudeHome) {
  const files = [];
  const projectsRoot = path.join(claudeHome, 'projects');
  try {
    for (const entry of fs.readdirSync(projectsRoot, { withFileTypes: true })) {
      if (entry.isDirectory()) files.push(...listMd(path.join(projectsRoot, entry.name, 'memory')));
    }
  } catch (err) {
    /* no projects dir */
  }
  files.push(...listMd(path.join(claudeHome, 'plans')));
  return files;
}

function projectRootsFromSessions(sessions) {
  const seen = new Set();
  for (const s of sessions) {
    if (s.projectDir && !seen.has(s.projectDir) && fs.existsSync(s.projectDir)) seen.add(s.projectDir);
  }
  return Array.from(seen);
}

module.exports = { memoryAndPlanFiles, projectRootsFromSessions };
