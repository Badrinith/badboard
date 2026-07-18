const codex = {
  id: 'codex',
  label: 'Codex',
  tint: '#5EE6A8',
  detect() {
    return false;
  },
  async parseSessions() {
    return [];
  },
  capabilities: { sessions: false, tokens: false, skills: false, projects: false },
};

module.exports = codex;
