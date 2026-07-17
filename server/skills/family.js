function familyFor(id) {
  const idx = id.indexOf(':');
  return idx === -1 ? 'personal' : id.slice(0, idx);
}

module.exports = { familyFor };
