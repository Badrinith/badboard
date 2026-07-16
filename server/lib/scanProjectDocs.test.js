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

test('returns absolute paths even when given relative root', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-'));
  fs.writeFileSync(path.join(tmpdir, 'README.md'), '# hi');
  fs.mkdirSync(path.join(tmpdir, 'docs'));
  fs.writeFileSync(path.join(tmpdir, 'docs', 'API.md'), '# api');

  // Change to the parent directory and use relative path
  const cwd = process.cwd();
  try {
    process.chdir(path.dirname(tmpdir));
    const relRoot = path.basename(tmpdir);
    const found = scanProjectDocs([relRoot]);

    // All returned files should be absolute paths
    for (const f of found) {
      expect(path.isAbsolute(f.file)).toBe(true);
    }
    expect(found.length).toBe(2);
  } finally {
    process.chdir(cwd);
  }
});

test('maxDepth: 0 returns only root-level .md files', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-'));
  fs.writeFileSync(path.join(root, 'ROOT.md'), '# root');
  fs.mkdirSync(path.join(root, 'subdir'));
  fs.writeFileSync(path.join(root, 'subdir', 'NESTED.md'), '# nested');

  const found = scanProjectDocs([root], { maxDepth: 0 }).map((f) => path.basename(f.file)).sort();
  expect(found).toEqual(['ROOT.md']);
});

test('skips dot-directories and noisy changelog filenames', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-'));
  fs.writeFileSync(path.join(root, 'README.md'), '# hi');
  fs.writeFileSync(path.join(root, 'CHANGELOG.md'), '# changelog');
  fs.mkdirSync(path.join(root, '.superpowers'), { recursive: true });
  fs.writeFileSync(path.join(root, '.superpowers', 'x.md'), '# hidden');

  const found = scanProjectDocs([root]).map((f) => path.basename(f.file)).sort();
  expect(found).toEqual(['README.md']);
});
