const fs = require('fs');
const os = require('os');
const path = require('path');
const { createFileCache } = require('./cache');

test('returns cached value while mtime is unchanged, invalidates on write', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cache-test-'));
  const file = path.join(dir, 'a.txt');
  fs.writeFileSync(file, 'v1');

  const cache = createFileCache();
  expect(cache.get(file)).toBeUndefined();
  cache.set(file, { value: 'v1' });
  expect(cache.get(file)).toEqual({ value: 'v1' });

  fs.writeFileSync(file, 'v2');
  expect(cache.get(file)).toBeUndefined();
});

test('prune evicts entries for files not in the active set', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cache-prune-test-'));
  const fileA = path.join(dir, 'a.txt');
  const fileB = path.join(dir, 'b.txt');
  fs.writeFileSync(fileA, 'a');
  fs.writeFileSync(fileB, 'b');

  const cache = createFileCache();
  cache.set(fileA, { value: 'a' });
  cache.set(fileB, { value: 'b' });

  fs.unlinkSync(fileA);
  cache.prune([fileB]);

  expect(cache.get(fileA)).toBeUndefined();
  expect(cache.get(fileB)).toEqual({ value: 'b' });
});
