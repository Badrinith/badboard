const express = require('express');
const { ADAPTERS, getActiveAdapter } = require('../agents/registry');

const router = express.Router();

router.get('/', async (req, res) => {
  const activeId = getActiveAdapter().id;
  const result = await Promise.all(ADAPTERS.map(async (a) => ({
    id: a.id,
    label: a.label,
    tint: a.tint,
    connected: a.detect(),
    capabilities: a.capabilities,
    active: a.id === activeId,
    // Real provider usage window (OpenAI for Codex, etc.); null if unsupported.
    usage: a.getUsage ? await a.getUsage().catch(() => null) : null,
  })));
  res.json(result);
});

module.exports = router;
