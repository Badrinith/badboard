const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseSessionFile, listSessionFiles } = require('./sessions');

test('parses token totals and time bounds from a session file', async () => {
  const file = path.join(__dirname, '__fixtures__', 'sample-session.jsonl');
  const session = await parseSessionFile(file);

  expect(session.sessionId).toBe('sess-1');
  expect(session.projectDir).toBe('/Users/test/proj');
  expect(session.messageCount).toBe(4);
  expect(session.tokens).toEqual({ input: 25, output: 45, cacheCreation: 5, cacheRead: 103 });
  expect(session.startTime).toBe('2026-07-01T10:00:00.000Z');
  expect(session.endTime).toBe('2026-07-01T10:05:10.000Z');
  expect(session.durationMs).toBe(310000);
});

test('skips malformed lines without throwing', async () => {
  const file = path.join(__dirname, '__fixtures__', 'malformed-session.jsonl');
  const session = await parseSessionFile(file);

  expect(session.sessionId).toBe('sess-2');
  expect(session.messageCount).toBe(2);
  expect(session.tokens.input).toBe(1);
});

test('listSessionFiles returns full paths of .jsonl files under project folders', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'list-session-files-'));
  const projectDir = path.join(root, '-Users-test-proj');
  fs.mkdirSync(projectDir);
  const expected = path.join(projectDir, 'sess-1.jsonl');
  fs.writeFileSync(expected, '');
  fs.writeFileSync(path.join(projectDir, 'not-a-session.txt'), '');

  expect(listSessionFiles(root)).toEqual([expected]);
});

test('captures per-model token splits and tool counts, excluding <synthetic>', async () => {
  const file = path.join(__dirname, '__fixtures__', 'model-tools-session.jsonl');
  const session = await parseSessionFile(file);

  expect(session.models['claude-sonnet-5']).toEqual({ input: 11, output: 22, cacheCreation: 5, cacheRead: 100 });
  expect(session.models['claude-opus-4-8']).toEqual({ input: 7, output: 8, cacheCreation: 0, cacheRead: 0 });
  expect(session.models['<synthetic>']).toBeUndefined();
  expect(session.tools).toEqual({ Bash: 2, Read: 1 });
});

test('captures absolute file paths from tool_use inputs, keeping duplicates', async () => {
  const file = path.join(__dirname, '__fixtures__', 'paths-session.jsonl');
  const session = await parseSessionFile(file);

  expect(session.filePaths).toEqual([
    '/Users/test/proj/a.js',
    '/Users/test/proj/a.js',
    '/Users/test/other/b.md',
  ]);
});

test('captures per-skill invocation counts from Skill tool_use blocks', async () => {
  const file = path.join(__dirname, '__fixtures__', 'skills-session.jsonl');
  const session = await parseSessionFile(file);

  expect(session.skills).toEqual({ 'superpowers:brainstorming': 2, init: 1 });
  expect(session.tools.Skill).toBe(3);
  expect(session.tools.Bash).toBe(1);
});
