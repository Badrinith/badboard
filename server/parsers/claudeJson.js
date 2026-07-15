const fs = require('fs');

function loadClaudeJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    return {};
  }
}

module.exports = { loadClaudeJson };
