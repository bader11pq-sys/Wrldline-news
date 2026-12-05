const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const batch = ['history-entities-f1.js', 'history-entities-f2.js'];
const ids = ['byzantine-empire', 'venice-republic', 'khmer-empire', 'srivijaya', 'ayutthaya', 'lapita', 'maori', 'tonga-maritime'];

function loadEntities() {
  const context = vm.createContext({ window: {} });
  for (const file of ['history-data.js', 'history-entities-a.js', 'history-entities-b.js', 'history-entities-c.js', 'history-entities-d.js', 'history-entities-e.js', ...batch]) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  }
  return context.window.WL_HISTORY.entities;
}

test('third history batch is present and complete', () => {
  const entities = loadEntities();
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  assert.equal(byId.size, entities.length, 'entity ids must be unique');
  for (const id of ids) {
    const entity = byId.get(id);
    assert.ok(entity, `${id} is missing`);
    assert.ok(entity.name && entity.en && entity.summary && entity.why, `${id} core copy missing`);
    assert.ok(entity.summary.length >= 300, `${id} summary is too short`);
    assert.equal(typeof entity.from, 'number');
    assert.equal(typeof entity.to, 'number');
    assert.ok(entity.from < entity.to, `${id} invalid period`);
    assert.ok(entity.chapters.length >= 4, `${id} needs four chapters`);
    assert.ok(entity.timeline.length >= 7, `${id} needs timeline depth`);
    assert.ok(entity.figures.length >= 4, `${id} needs figures`);
    assert.ok(entity.sources.length >= 3, `${id} needs three sources`);
    for (const source of entity.sources) assert.equal(new URL(source.url).protocol, 'https:');
    for (const connection of entity.connections) assert.ok(byId.has(connection.id), `${id} has unknown connection ${connection.id}`);
    for (const event of entity.timeline) assert.ok(event.title && event.label, `${id} has incomplete timeline event`);
    assert.doesNotMatch(JSON.stringify(entity), /\b(?:TODO|TBD|undefined|NaN)\b/i);
  }
});

test('third batch script order is wired into both history pages', () => {
  for (const file of ['history-explore.html', 'history-dossier.html']) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    const f1 = html.indexOf('history-entities-f1.js');
    const f2 = html.indexOf('history-entities-f2.js');
    const app = html.indexOf('history-app.js');
    assert.ok(f1 >= 0 && f2 > f1 && app > f2, `${file} load order invalid`);
  }
});
