const express = require('express');
const { ADAPTERS } = require('../agents/registry');
const { loadConfig } = require('../state/config');

const router = express.Router();

router.get('/', (req, res) => {
  const activeId = loadConfig().agent || 'claude';
  const result = ADAPTERS.map((a) => ({
    id: a.id,
    label: a.label,
    tint: a.tint,
    connected: a.detect(),
    capabilities: a.capabilities,
    active: a.id === activeId,
  }));
  res.json(result);
});

module.exports = router;
