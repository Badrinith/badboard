const fs = require('fs');

function loadInstalledPlugins(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    return { plugins: {} };
  }
}

module.exports = { loadInstalledPlugins };
