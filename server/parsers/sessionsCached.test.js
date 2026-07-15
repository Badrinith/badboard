const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseAllSessionsCached } = require('./sessionsCached');

test('parses sessions from a projects root and caches on second call', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sessions-cached-'));
  const projectDir = path.join(root, '-Users-test-proj');
  fs.mkdirSync(projectDir);
  fs.writeFileSync(
    path.join(projectDir, 'sess-1.jsonl'),
    '{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"sess-1","cwd":"/Users/test/proj"}\n'
  );

  const first = await parseAllSessionsCached(root);
  expect(first).toHaveLength(1);
  expect(first[0].sessionId).toBe('sess-1');

  const second = await parseAllSessionsCached(root);
  expect(second).toHaveLength(1);
  expect(second[0]).toEqual(first[0]);
});

test('evicts sessions for files deleted from disk between calls', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sessions-cached-prune-'));
  const projectDir = path.join(root, '-Users-test-proj');
  fs.mkdirSync(projectDir);
  const filePath1 = path.join(projectDir, 'sess-a.jsonl');
  const filePath2 = path.join(projectDir, 'sess-b.jsonl');
  fs.writeFileSync(
    filePath1,
    '{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"sess-a","cwd":"/Users/test/proj"}\n'
  );
  fs.writeFileSync(
    filePath2,
    '{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"sess-b","cwd":"/Users/test/proj"}\n'
  );

  const first = await parseAllSessionsCached(root);
  expect(first).toHaveLength(2);

  fs.unlinkSync(filePath1);

  const second = await parseAllSessionsCached(root);
  expect(second).toHaveLength(1);
  expect(second[0].sessionId).toBe('sess-b');
});
