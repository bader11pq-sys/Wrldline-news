const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

function loadEntities() {
  const context = vm.createContext({ window: {} });
  for (const file of ['history-data.js', 'history-entities-a.js', 'history-entities-b.js', 'history-entities-c.js', 'history-entities-d.js', 'history-entities-e.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  }
  return context.window.WL_HISTORY.entities;
}

test('the second featured history batch is loaded and structurally complete', () => {
  const entities = loadEntities();
  const ids = ['sumer', 'akkadian', 'neo-babylonian', 'neo-assyrian', 'sasanian', 'mamluk'];
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  for (const id of ids) {
    const entity = byId.get(id);
    assert.ok(entity, `${id} is missing`);
    assert.ok(entity.name && entity.en && entity.summary && entity.why, `${id} missing core copy`);
    assert.equal(typeof entity.from, 'number', `${id} missing start year`);
    assert.equal(typeof entity.to, 'number', `${id} missing end year`);
    assert.ok(entity.from < entity.to, `${id} has invalid period`);
    assert.ok(entity.facts.length >= 3, `${id} needs facts`);
    assert.ok(entity.chapters.length >= 1, `${id} needs chapters`);
    assert.ok(entity.timeline.length >= 5, `${id} needs timeline depth`);
    assert.ok(entity.connections.length >= 2, `${id} needs historical connections`);
    assert.ok(entity.sources.length >= 3, `${id} needs at least three sources`);
    for (const source of entity.sources) assert.equal(new URL(source.url).protocol, 'https:');
    for (const event of entity.timeline) assert.ok(event.title && event.label, `${id} has incomplete timeline event`);
    for (const text of [entity.name, entity.summary, entity.why, JSON.stringify(entity.chapters), JSON.stringify(entity.debates)]) {
      assert.doesNotMatch(text, /\b(?:TODO|TBD|undefined|NaN)\b/i, `${id} contains placeholder text`);
    }
  }
});

test('the dossier template loads the second batch after the first featured batch', () => {
  const html = fs.readFileSync(path.join(root, 'history-dossier.html'), 'utf8');
  const first = html.indexOf('history-entities-d.js');
  const second = html.indexOf('history-entities-e.js');
  const app = html.indexOf('history-app.js');
  assert.ok(first >= 0 && second > first && app > second);
});

test('atlas dossier aliases cover the six new entities and current atlas spellings', () => {
  const html = fs.readFileSync(path.join(root, 'history-atlas.html'), 'utf8');
  for (const alias of [
    "Sumer:'sumer'",
    "'Akkadian Empire':'akkadian'",
    "'Babylonia':'neo-babylonian'",
    "Assyria:'neo-assyrian'",
    "'Sasanian Empire':'sasanian'",
    "'Mamluke Sultanate':'mamluk'",
  ]) assert.ok(html.includes(alias), `${alias} missing from atlas mapping`);
});
