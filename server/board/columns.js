const SIXTY_DAYS = 60 * 86400000;

function autoColumn(card, now) {
  if (card.collapsed) {
    return card.itemCount > 0 && card.doneCount === card.itemCount ? 'done' : 'backlog';
  }
  if (card.checked === true) return 'done';
  if (card.severity === 'blocker') return 'next';
  if (card.dueDate) {
    const due = new Date(card.dueDate).getTime();
    if (!Number.isNaN(due) && due - now <= SIXTY_DAYS) return 'next';
  }
  return 'backlog';
}

function applyOverrides(cards, overrides, now) {
  const ov = overrides || {};
  const colOverrides = ov.columns || {};
  const dismissed = ov.dismissed || [];
  const dismissedSet = new Set(dismissed);
  const columns = { backlog: [], next: [], inprogress: [], done: [] };

  for (const card of cards) {
    if (dismissedSet.has(card.id)) continue;
    const col = colOverrides[card.id] || autoColumn(card, now);
    (columns[col] || columns.backlog).push(card);
  }
  return { columns, dismissed };
}

module.exports = { autoColumn, applyOverrides };
