const fs = require('fs');
const path = require('path');
const readline = require('readline');

async function parseSessionFile(filePath) {
  const stream = fs.createReadStream(filePath, { encoding: 'utf8' });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  let sessionId = null;
  let projectDir = null;
  let startTime = null;
  let endTime = null;
  let messageCount = 0;
  const tokens = { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 };
  const models = {};
  const tools = {};
  const filePaths = [];
  const skills = {};

  for await (const line of rl) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch (err) {
      continue;
    }

    if (!sessionId && entry.sessionId) sessionId = entry.sessionId;
    if (!projectDir && entry.cwd) projectDir = entry.cwd;

    if (entry.timestamp) {
      if (!startTime || entry.timestamp < startTime) startTime = entry.timestamp;
      if (!endTime || entry.timestamp > endTime) endTime = entry.timestamp;
    }

    if (entry.type === 'user' || entry.type === 'assistant') {
      messageCount += 1;
    }

    const usage = entry.message && entry.message.usage;
    if (usage) {
      tokens.input += usage.input_tokens || 0;
      tokens.output += usage.output_tokens || 0;
      tokens.cacheCreation += usage.cache_creation_input_tokens || 0;
      tokens.cacheRead += usage.cache_read_input_tokens || 0;
    }

    const msg = entry.message;
    if (msg && usage && msg.model && msg.model !== '<synthetic>') {
      const m = models[msg.model] || (models[msg.model] = { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 });
      m.input += usage.input_tokens || 0;
      m.output += usage.output_tokens || 0;
      m.cacheCreation += usage.cache_creation_input_tokens || 0;
      m.cacheRead += usage.cache_read_input_tokens || 0;
    }
    if (msg && Array.isArray(msg.content)) {
      for (const block of msg.content) {
        if (block && block.type === 'tool_use' && block.name) {
          tools[block.name] = (tools[block.name] || 0) + 1;
        }
        if (block && block.type === 'tool_use' && block.name === 'Skill' && block.input && typeof block.input.skill === 'string') {
          skills[block.input.skill] = (skills[block.input.skill] || 0) + 1;
        }
        if (block && block.type === 'tool_use' && block.input) {
          for (const key of ['file_path', 'path', 'notebook_path']) {
            const v = block.input[key];
            if (typeof v === 'string' && v.startsWith('/')) filePaths.push(v);
          }
        }
      }
    }
  }

  if (!sessionId) sessionId = path.basename(filePath, '.jsonl');
  if (!projectDir) projectDir = decodeProjectFolder(path.basename(path.dirname(filePath)));

  return {
    sessionId,
    projectDir,
    filePath,
    startTime,
    endTime,
    durationMs: startTime && endTime ? new Date(endTime) - new Date(startTime) : 0,
    messageCount,
    tokens,
    models,
    tools,
    filePaths,
    skills,
  };
}

function decodeProjectFolder(folderName) {
  return folderName.startsWith('-') ? folderName.replace(/-/g, '/') : folderName;
}

function listSessionFiles(projectsRoot) {
  if (!fs.existsSync(projectsRoot)) return [];
  const projectFolders = fs
    .readdirSync(projectsRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name);

  const files = [];
  for (const folder of projectFolders) {
    const folderPath = path.join(projectsRoot, folder);
    const sessionFiles = fs.readdirSync(folderPath).filter((f) => f.endsWith('.jsonl'));
    for (const file of sessionFiles) {
      files.push(path.join(folderPath, file));
    }
  }
  return files;
}

async function parseAllSessions(projectsRoot) {
  const files = listSessionFiles(projectsRoot);
  const sessions = [];
  for (const full of files) {
    try {
      sessions.push(await parseSessionFile(full));
    } catch (err) {
      continue;
    }
  }
  return sessions;
}

module.exports = { parseSessionFile, parseAllSessions, decodeProjectFolder, listSessionFiles };
