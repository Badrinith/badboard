const express = require('express');
const { ADAPTERS, getActiveAdapter } = require('../agents/registry');

const router = express.Router();

router.get('/', (req, res) => {
  const activeId = getActiveAdapter().id;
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
