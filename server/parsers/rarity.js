function rarityFor(count) {
  if (count === 0) return 'uncaught';
  if (count < 3) return 'common';
  if (count < 10) return 'rare';
  if (count < 30) return 'epic';
  return 'legendary';
}

module.exports = { rarityFor };
