const path = require('path');
const crypto = require('crypto');

function collapseItems(items) {
  const checkboxByFile = new Map();
  const passthrough = [];

  for (const item of items) {
    if (item.kind === 'checkbox') {
      if (!checkboxByFile.has(item.sourceFile)) checkboxByFile.set(item.sourceFile, []);
      checkboxByFile.get(item.sourceFile).push(item);
    } else {
      passthrough.push({ ...item, collapsed: false });
    }
  }

  const cards = [...passthrough];
  for (const [sourceFile, group] of checkboxByFile.entries()) {
    if (group.length > 5) {
      const doneCount = group.filter((g) => g.checked === true).length;
      const base = path.basename(sourceFile);
      cards.push({
        collapsed: true,
        id: crypto.createHash('sha1').update('collapse::' + sourceFile).digest('hex').slice(0, 12),
        sourceFile,
        heading: null,
        project: group[0].project,
        title: `${base} — ${group.length} steps`,
        itemCount: group.length,
        doneCount,
        severity: 'none',
        dueDate: null,
        checked: null,
        items: group,
      });
    } else {
      for (const g of group) cards.push({ ...g, collapsed: false });
    }
  }
  return cards;
}

module.exports = { collapseItems };
