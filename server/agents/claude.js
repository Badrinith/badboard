const fs = require('fs');
const { parseAllSessionsCached } = require('../parsers/sessionsCached');
const { CLAUDE_PROJECTS } = require('../lib/paths');
const { clearRootCache } = require('../projects/discover');

const claude = {
  id: 'claude',
  label: 'Claude',
  tint: '#F5B33F',
  detect() {
    return fs.existsSync(CLAUDE_PROJECTS);
  },
  async parseSessions() {
    clearRootCache();
    return parseAllSessionsCached(CLAUDE_PROJECTS);
  },
  capabilities: { sessions: true, tokens: true, skills: true, projects: true },
};

module.exports = claude;
