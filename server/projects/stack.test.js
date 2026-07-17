// server/projects/stack.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { detectStack, previewKind } = require('./stack');

function dir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'stack-'));
}

test('detects an Xcode project as SwiftUI/iOS', () => {
  const d = dir();
  fs.mkdirSync(path.join(d, 'App.xcodeproj'));
  expect(detectStack(d)).toEqual(['SwiftUI', 'iOS']);
});

test('detects gradle as Kotlin/Compose and flutter as Flutter/Dart', () => {
  const g = dir();
  fs.writeFileSync(path.join(g, 'build.gradle.kts'), '');
  expect(detectStack(g)).toEqual(['Kotlin', 'Compose']);

  const f = dir();
  fs.writeFileSync(path.join(f, 'pubspec.yaml'), '');
  expect(detectStack(f)).toEqual(['Flutter', 'Dart']);
});

test('detects a node project and reads react/vite from package.json deps', () => {
  const d = dir();
  fs.writeFileSync(
    path.join(d, 'package.json'),
    JSON.stringify({ dependencies: { react: '19' }, devDependencies: { vite: '8' } })
  );
  expect(detectStack(d)).toEqual(['Node', 'React', 'Vite']);
});

test('a node project with a corrupt package.json still reports Node', () => {
  const d = dir();
  fs.writeFileSync(path.join(d, 'package.json'), 'not json{');
  expect(detectStack(d)).toEqual(['Node']);
});

test('a marker-less root returns an empty stack', () => {
  expect(detectStack(dir())).toEqual([]);
});

test('previewKind maps stacks to preview types', () => {
  expect(previewKind(['SwiftUI', 'iOS'])).toBe('map');
  expect(previewKind(['Kotlin', 'Compose'])).toBe('map');
  expect(previewKind(['Node', 'React'])).toBe('chart');
  expect(previewKind(['Flutter', 'Dart'])).toBe('list');
  expect(previewKind(['Swift'])).toBe('bar');
  expect(previewKind([])).toBe('grid');
});
