import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import JSZip from 'jszip';
import { cleanLayout, toEditable } from '../src/services/importer';
import { R2_IMAGE_ROUTE } from '../src/services/r2ImagePath';
import { disposeImport, prepareImport, replaceImportAssets } from '../src/services/importPreview';

function installDocument() {
  const { window } = parseHTML('<html><body></body></html>');
  Object.assign(globalThis, { document: window.document, Node: window.Node });
}

test('Reading diagram survives ZIP import, local preview, R2 upload substitution, save and render', async () => {
  installDocument();
  const data = {
    title: 'Water cycle',
    parts: [{
      questions: [1],
      topic_content: '<h2>The water cycle</h2><p>Water evaporates.</p>',
      question_content: '<p>Label the diagram.</p><img src="./assets/diagram.png" alt="Water cycle diagram"><p>1. {CAU_1}</p>',
    }],
  };
  const zip = new JSZip();
  zip.file('WaterCycle.json', JSON.stringify(data));
  zip.file('assets/diagram.png', new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]));
  const plan = await prepareImport([new File([await zip.generateAsync({ type: 'arraybuffer' })], 'WaterCycle.zip')], 'reading');
  try {
    assert.equal(plan.errors.length, 0);
    const { test } = plan.candidates[0];
    const { url } = plan.images[0];
    const preview = cleanLayout(test.parts[0].questionHtml, new Set([url]));
    assert.ok(preview.includes(url));
    assert.match(preview, /alt="Water cycle diagram"/);
    assert.match(preview, /data-slot="s0"/);
    assert.doesNotMatch(cleanLayout(test.parts[0].questionHtml), /<img/);

    const r2 = 'https://media.example.org/ielts/images/' + 'a'.repeat(64) + '.png';
    const ready = replaceImportAssets(test, new Map([[url, r2]]));
    const saved = cleanLayout(ready.parts[0].questionHtml);
    const rendered = cleanLayout(saved);
    assert.ok(rendered.includes(R2_IMAGE_ROUTE + 'a'.repeat(64) + '.png'));
    assert.ok(!rendered.includes(r2));
    assert.ok(!rendered.includes(url));
    assert.match(rendered, /data-slot="s0"/);
    assert.match(rendered, /referrerpolicy="no-referrer"/);
  } finally {
    disposeImport(plan);
  }
});

test('unavailable or untrusted diagram URLs stay inert and their diagnostic survives a second pass', () => {
  installDocument();
  const candidate = [
    'https://external.test/track.png',
    'https://external.test/images/' + 'a'.repeat(64) + '.png?tracking=1',
    'https://external.test/images/' + 'a'.repeat(64) + '.svg',
    'javascript:alert(1)',
    'blob:untracked',
    '//evil.test/images/' + 'a'.repeat(64) + '.png',
    'http://evil.test/images/' + 'a'.repeat(64) + '.png',
    'https://media.example.org@evil.test/images/' + 'a'.repeat(64) + '.png',
    R2_IMAGE_ROUTE + '../' + 'a'.repeat(64) + '.png',
  ];
  for (const url of candidate) {
    const sanitized = cleanLayout(cleanLayout('<img src="' + url + '" onerror="alert(1)">'));
    assert.doesNotMatch(sanitized, /<img|onerror=/);
    assert.match(sanitized, /class="source-image-missing"/);
  }
  const remote = 'https://external.test/images/' + 'a'.repeat(64) + '.png';
  const stored = cleanLayout('<img src="' + remote + '">');
  assert.doesNotMatch(stored, /external\.test/);
  assert.match(stored, /src="\/api\/media\/images\//);
  const raw = toEditable({ parts: [{ topic_content: '<h2>Passage</h2>', question_content: '<img src="' + remote + '">' }] });
  assert.doesNotMatch(raw.parts[0].questionHtml, /<img/);
});

test('zipped Reading JSON resolves images relative to the source without cross-linking repeated names', async () => {
  installDocument();
  async function fixture(name: string, color: number) {
    const zip = new JSZip();
    for (const dir of ['section-a','section-b']) {
      const payload = {
        parts: [{
          topic_content: '<h2>' + dir + '</h2>',
          question_content: '<img src="./figures/My%20diagram.png?cache=1"><p>{CAU_1}</p>',
          questions: [1],
        }],
      };
      zip.file(dir+'/source.json', JSON.stringify(payload));
      zip.file(dir+'/figures/My diagram.png', new Uint8Array([color,dir==='section-a'?1:2]));
    }
    return new File([await zip.generateAsync({type:'arraybuffer'})],name);
  }
  const plan = await prepareImport([await fixture('red.zip',1),await fixture('blue.zip',2)], 'reading');
  try {
    assert.equal(plan.errors.length,0);
    assert.equal(plan.candidates.length,4);
    const used = plan.candidates.map(c => c.test.parts[0].questionHtml.match(/src="([^"]+)"/)?.[1]);
    assert.equal(new Set(used).size,4);
    for(const [i,c] of plan.candidates.entries()) {
      const blob = plan.images.find(image=>image.url===used[i])!.blob;
      const file = new Uint8Array(await blob.arrayBuffer());
      assert.equal(file[0],c.name.startsWith('red.zip/')?1:2);
      assert.equal(file[1],c.name.includes('/section-a/')?1:2);
    }
  } finally {
    disposeImport(plan);
  }
});

test('stored same-origin image paths protect shared R2 images against Trash cleanup', async () => {
 const { managedMedia, unreferencedMedia } = await import('../server/trashRoutes');
 const config = { publicUrl:'https://media.example.test/cache', accountId:'', accessKeyId:'', secretAccessKey:'', bucket:'' };
 const name = 'a'.repeat(64) + '.webp';
 const legacy = managedMedia('<img src="' + config.publicUrl + '/images/' + name + '">',config,'');
 const canonical = managedMedia('<img src="' + R2_IMAGE_ROUTE + name + '">',config,'');
 assert.deepEqual([...canonical], ['r2:images/'+name]);
 assert.deepEqual(unreferencedMedia(legacy,canonical),[]);
 assert.deepEqual([...managedMedia('<img src="'+R2_IMAGE_ROUTE+name+'?foo=bar">',config,'')],[]);
});
