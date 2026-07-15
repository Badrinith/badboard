const fs = require('fs');
const path = require('path');
const { parseSessionFile } = require('./sessions');
const { createFileCache } = require('../cache');

const cache = createFileCache();

async function parseAllSessionsCached(projectsRoot) {
  if (!fs.existsSync(projectsRoot)) return [];
  const projectFolders = fs
    .readdirSync(projectsRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name);

  const sessions = [];
  for (const folder of projectFolders) {
    const folderPath = path.join(projectsRoot, folder);
    const files = fs.readdirSync(folderPath).filter((f) => f.endsWith('.jsonl'));
    for (const file of files) {
      const full = path.join(folderPath, file);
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
  }
  return sessions;
}

module.exports = { parseAllSessionsCached };
