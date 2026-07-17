// USD per 1,000,000 tokens. Bundled estimates from the Anthropic model
// catalogue — NOT billed amounts. Update when pricing changes.
const PRICING_VERSION = '2026-07-17';

const PRICING = {
  'claude-fable-5': { input: 10, output: 50 },
  'claude-opus-4-8': { input: 5, output: 25 },
  'claude-opus-4-7': { input: 5, output: 25 },
  'claude-opus-4-6': { input: 5, output: 25 },
  'claude-sonnet-5': { input: 3, output: 15 },
  'claude-sonnet-4-6': { input: 3, output: 15 },
  'claude-haiku-4-5': { input: 1, output: 5 },
};

const CACHE_WRITE_MULTIPLIER = 1.25; // 5-minute TTL cache writes
const CACHE_READ_MULTIPLIER = 0.1;

function costForModels(models) {
  let total = 0;
  for (const [id, t] of Object.entries(models || {})) {
    const rate = PRICING[id];
    if (!rate || !t) continue;
    total += ((t.input || 0) / 1e6) * rate.input;
    total += ((t.output || 0) / 1e6) * rate.output;
    total += ((t.cacheCreation || 0) / 1e6) * rate.input * CACHE_WRITE_MULTIPLIER;
    total += ((t.cacheRead || 0) / 1e6) * rate.input * CACHE_READ_MULTIPLIER;
  }
  return total;
}

module.exports = { PRICING, PRICING_VERSION, CACHE_WRITE_MULTIPLIER, CACHE_READ_MULTIPLIER, costForModels };
