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
