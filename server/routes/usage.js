const express = require('express');
const { fetchOpenAIUsage } = require('../agents/openaiUsage');

const router = express.Router();

// Cache the OpenAI response briefly — the frontend polls, and the Costs API is
// rate-limited and slow. 5 minutes is well within useful freshness for
// month-to-date spend. A failed/unconnected result is cached too so a missing
// key doesn't hammer the network on every poll.
const TTL_MS = 5 * 60 * 1000;
let cache = { at: 0, value: null };

router.get('/openai', async (req, res) => {
  const now = Date.now();
  if (cache.value && now - cache.at < TTL_MS) return res.json(cache.value);

  const value = await fetchOpenAIUsage();
  cache = { at: now, value };
  res.json(value);
});

// Exposed so tests can reset between cases.
function _resetCache() { cache = { at: 0, value: null }; }

module.exports = router;
module.exports._resetCache = _resetCache;
