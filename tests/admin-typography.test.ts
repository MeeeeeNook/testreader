import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css=readFileSync(new URL('../src/admin-typography.css',import.meta.url),'utf8');
const entry=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');

test('Admin typography loads after legacy UI sheets and declares only the five named text sizes',()=>{
  const styles=Array.from(entry.matchAll(/import .['"]?\.\/([\w-]+\.css)/g), match=>match[1]);
  assert.equal(styles.at(-1),'admin-typography.css');
  const sizes=Array.from(css.matchAll(/--admin-(?:title|section|subhead|body|label):\s*(\d+)px/g), m=>Number(m[1]));
  assert.deepEqual(sizes,[28,20,16,14,12]);
  assert.doesNotMatch(css,/font-size:\s*\d/);
});
test('Admin type scale excludes authored content and keeps mobile chrome at 44px',()=>{
  assert.match(css,/#studioHub \.admin-shell/);
  assert.match(css,/\.document-editor-content, \.document-editor-content \*/);
  assert.match(css,/\.preview-reading-layout article > div \*/);
  assert.match(css,/\.app, \.app \*/);
  assert.match(css,/@media \(max-width: 760px\)/);
  assert.match(css,/min-height:\s*44px/);
  assert.doesNotMatch(css,/(?:^|\n)\s*(?:body|:root|#studioHub\s*\{)\b/m);
});
