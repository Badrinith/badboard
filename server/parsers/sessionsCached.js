const { parseSessionFile, listSessionFiles } = require('./sessions');
const { createFileCache } = require('../cache');

const cache = createFileCache();

async function parseAllSessionsCached(projectsRoot) {
  const files = listSessionFiles(projectsRoot);
  cache.prune(files);

  const sessions = [];
  for (const full of files) {
    const cached = cache.get(full);
    if (cached) {
      sessions.push(cached);
      continue;
    }
    try {
      const parsed = await parseSessionFile(full);
      cache.set(full, parsed);
      sessions.push(parsed);
    } catch (err) {
      continue;
    }
  }
  return sessions;
}

module.exports = { parseAllSessionsCached };
