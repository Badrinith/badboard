const fs = require('fs');
const path = require('path');
const os = require('os');

const GEMINI_CONVERSATIONS = path.join(os.homedir(), '.gemini', 'antigravity', 'conversations');

const gemini = {
  id: 'gemini',
  label: 'Gemini',
  tint: '#8B93FF',
  detect() {
    if (!fs.existsSync(GEMINI_CONVERSATIONS)) return false;
    try {
      return fs.readdirSync(GEMINI_CONVERSATIONS).some((f) => f.endsWith('.db'));
    } catch (_) {
      return false;
    }
  },
  async parseSessions() {
    // SQLite files use protobuf encoding — not parseable without schema
    return [];
  },
  capabilities: { sessions: false, tokens: false, skills: false, projects: false },
};

module.exports = gemini;
