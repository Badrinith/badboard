const express = require('express');
const { loadConfig, saveConfig } = require('../state/config');

const router = express.Router();

router.get('/', (req, res) => res.json(loadConfig()));
router.post('/', (req, res) => res.json(saveConfig(req.body || {})));

module.exports = router;
