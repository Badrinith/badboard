const os = require('os');
const path = require('path');

const CLAUDE_HOME = process.env.CLAUDE_HOME_OVERRIDE || path.join(os.homedir(), '.claude');
const CLAUDE_PROJECTS = path.join(CLAUDE_HOME, 'projects');
const CLAUDE_JSON_PATH = process.env.CLAUDE_JSON_OVERRIDE || path.join(os.homedir(), '.claude.json');
const INSTALLED_PLUGINS_PATH = path.join(CLAUDE_HOME, 'plugins', 'installed_plugins.json');

module.exports = { CLAUDE_HOME, CLAUDE_PROJECTS, CLAUDE_JSON_PATH, INSTALLED_PLUGINS_PATH };
