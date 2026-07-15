const fs = require('fs');
const path = require('path');
const { scanProjectDocs } = require('../lib/scanProjectDocs');
const { extractPendingItems } = require('../parsers/pendingItems');
const { collapseItems } = require('./collapse');
const { applyOverrides } = require('./columns');
const { memoryAndPlanFiles, projectRootsFromSessions } = require('./sources');

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    return null;
  }
}

function assembleBoard({ claudeHome, sessions, overrides, now, scanOptOut }) {
  const optOut = new Set(scanOptOut || []);
  const items = [];

  for (const file of memoryAndPlanFiles(claudeHome)) {
    const text = readText(file);
    if (text !== null) items.push(...extractPendingItems(text, file, '~/.claude'));
  }

  const roots = projectRootsFromSessions(sessions).filter((r) => !optOut.has(r));
  for (const { file, root } of scanProjectDocs(roots)) {
    const text = readText(file);
    if (text !== null) items.push(...extractPendingItems(text, file, path.basename(root)));
  }

  const cards = collapseItems(items);
  const { columns, dismissed } = applyOverrides(cards, overrides, now);
  const counts = {
    backlog: columns.backlog.length,
    next: columns.next.length,
    inprogress: columns.inprogress.length,
    done: columns.done.length,
  };
  return { columns, dismissed, counts };
}

module.exports = { assembleBoard };
