const path = require('path');
const express = require('express');
const apiRouter = require('./routes/api');
const boardRouter = require('./routes/board');
const configRouter = require('./routes/config');

const app = express();
const PORT = process.env.PORT || 4173;

app.use('/api', apiRouter);
app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use(express.json());
app.use('/api/board', boardRouter);
app.use('/api/config', configRouter);

app.use(express.static(path.join(__dirname, '..', 'frontend', 'dist')));
app.get(/^(?!\/api)/, (req, res, next) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'dist', 'index.html'), (err) => {
    if (err) next();
  });
});

if (require.main === module) {
  app.listen(PORT, 'localhost', () => {
    console.log(`Claude Dashboard running at http://localhost:${PORT}`);
  });
}

module.exports = app;
