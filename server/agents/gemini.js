const gemini = {
  id: 'gemini',
  label: 'Gemini',
  tint: '#8B93FF',
  detect() {
    return false;
  },
  async parseSessions() {
    return [];
  },
  capabilities: { sessions: false, tokens: false, skills: false, projects: false },
};

module.exports = gemini;
