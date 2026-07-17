const fs = require('fs');
const path = require('path');

function exists(root, f) {
  try {
    return fs.existsSync(path.join(root, f));
  } catch (err) {
    return false;
  }
}

function hasXcode(root) {
  try {
    return fs.readdirSync(root).some((f) => f.endsWith('.xcodeproj'));
  } catch (err) {
    return false;
  }
}

// package.json is read for dependency NAMES only — never source code.
function nodeStack(root) {
  const out = ['Node'];
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const deps = pkg.dependencies || {};
    const dev = pkg.devDependencies || {};
    if (deps.react || dev.react) out.push('React');
    if (deps.vite || dev.vite) out.push('Vite');
  } catch (err) {
    /* corrupt package.json — still a Node project */
  }
  return out;
}

function detectStack(root) {
  if (hasXcode(root)) return ['SwiftUI', 'iOS'];
  if (exists(root, 'build.gradle') || exists(root, 'build.gradle.kts')) return ['Kotlin', 'Compose'];
  if (exists(root, 'pubspec.yaml')) return ['Flutter', 'Dart'];
  if (exists(root, 'Package.swift')) return ['Swift'];
  if (exists(root, 'go.mod')) return ['Go'];
  if (exists(root, 'Cargo.toml')) return ['Rust'];
  if (exists(root, 'requirements.txt') || exists(root, 'pyproject.toml')) return ['Python'];
  if (exists(root, 'package.json')) return nodeStack(root);
  return [];
}

function previewKind(stack) {
  const s = stack || [];
  if (s.includes('iOS') || s.includes('Compose')) return 'map';
  if (s.includes('React')) return 'chart';
  if (s.includes('Flutter')) return 'list';
  if (s.includes('Swift')) return 'bar';
  return 'grid';
}

module.exports = { detectStack, previewKind };
