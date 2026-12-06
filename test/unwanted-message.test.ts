import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const unwanted = [
  'Your policy', " doesn't answer part of this question. ",
  'Our team can check the rest:',
].join('');

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : /\.(ts|tsx|css)$/.test(path) ? [path] : [];
  });
}

test('the unwanted partial-answer message is absent from backend and frontend response code', () => {
  const files = [...sourceFiles('src'), ...sourceFiles('frontend/src')];
  const matches = files.filter((file) => readFileSync(file, 'utf8').includes(unwanted));
  assert.deepEqual(matches, []);
});
