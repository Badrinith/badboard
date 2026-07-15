const fs = require('fs');
const os = require('os');
const path = require('path');
const { scanProjectDocs } = require('./scanProjectDocs');

test('finds .md within depth, skips node_modules and oversized files', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-'));
  fs.writeFileSync(path.join(root, 'README.md'), '# hi');
  fs.mkdirSync(path.join(root, 'docs'));
  fs.writeFileSync(path.join(root, 'docs', 'PLAN.md'), '# plan');
  fs.mkdirSync(path.join(root, 'node_modules', 'pkg'), { recursive: true });
  fs.writeFileSync(path.join(root, 'node_modules', 'pkg', 'SKIP.md'), '# skip');
  fs.writeFileSync(path.join(root, 'BIG.md'), 'x'.repeat(600 * 1024));

  const found = scanProjectDocs([root, '/does/not/exist']).map((f) => path.basename(f.file)).sort();
  expect(found).toEqual(['PLAN.md', 'README.md']);
});
