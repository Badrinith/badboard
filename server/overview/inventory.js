const fs = require('fs');
const path = require('path');

function listFiles(dir, ext) {
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith(ext));
  } catch (err) {
    return [];
  }
}

function countIdeas(claudeHome) {
  const plans = listFiles(path.join(claudeHome, 'plans'), '.md').length;

  let specs = 0;
  const projectsRoot = path.join(claudeHome, 'projects');
  try {
    for (const entry of fs.readdirSync(projectsRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      specs += listFiles(path.join(projectsRoot, entry.name, 'memory'), '.md').filter(
        (f) => f.toLowerCase() !== 'memory.md'
      ).length;
    }
  } catch (err) {
    /* no projects dir */
  }

  return { plans, specs, total: plans + specs };
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    return null;
  }
}

function countHooksIn(file) {
  const cfg = readJson(file);
  if (!cfg || !cfg.hooks || typeof cfg.hooks !== 'object') return 0;
  let n = 0;
  for (const list of Object.values(cfg.hooks)) {
    if (Array.isArray(list)) n += list.length;
  }
  return n;
}

function countAutomations(claudeHome) {
  const hooks =
    countHooksIn(path.join(claudeHome, 'settings.json')) +
    countHooksIn(path.join(claudeHome, 'settings.local.json'));
  const tasks = listFiles(path.join(claudeHome, 'tasks'), '.json').length;
  return { hooks, tasks, total: hooks + tasks };
}

module.exports = { countIdeas, countAutomations };
