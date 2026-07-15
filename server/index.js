const path = require('path');
const express = require('express');
const apiRouter = require('./routes/api');

const app = express();
const PORT = process.env.PORT || 4173;

app.use('/api', apiRouter);
app.get('/api/health', (req, res) => res.json({ ok: true }));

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
