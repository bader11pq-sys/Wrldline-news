import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const atlas = path.join(root, 'atlas-data');
const index = JSON.parse(fs.readFileSync(path.join(atlas, 'index.json'), 'utf8'));

const walkNumbers = (value, callback) => {
  if (typeof value === 'number') callback(value);
  else if (Array.isArray(value)) for (const item of value) walkNumbers(item, callback);
};

test('atlas manifest lists existing JSON snapshots exactly once', () => {
  assert.ok(Array.isArray(index.years));
  assert.ok(index.years.length > 0);
  assert.equal(new Set(index.years).size, index.years.length);
  for (const year of index.years) {
    assert.equal(Number.isInteger(year), true, `invalid year ${year}`);
    const file = path.join(atlas, `${year}.json`);
    assert.equal(fs.existsSync(file), true, `missing atlas snapshot ${year}`);
    assert.doesNotThrow(() => JSON.parse(fs.readFileSync(file, 'utf8')));
  }
});

test('atlas snapshots contain valid named records and bounded coordinates', () => {
  for (const year of index.years) {
    const records = JSON.parse(fs.readFileSync(path.join(atlas, `${year}.json`), 'utf8'));
    assert.ok(Array.isArray(records), `${year} is not an array`);
    for (const record of records) {
      assert.equal(typeof record.n, 'string', `${year}: missing display name`);
      assert.equal(typeof record.s, 'string', `${year}: missing source name`);
      assert.ok(Array.isArray(record.p), `${year}/${record.n}: missing polygons`);
      walkNumbers(record.p, (number) => assert.ok(Number.isFinite(number), `${year}/${record.n}: non-finite coordinate`));
      if (Array.isArray(record.c)) {
        assert.equal(record.c.length, 2);
        assert.ok(record.c[0] >= -180 && record.c[0] <= 180, `${year}/${record.n}: longitude out of range`);
        assert.ok(record.c[1] >= -90 && record.c[1] <= 90, `${year}/${record.n}: latitude out of range`);
      }
      if (record.a !== undefined) assert.equal(typeof record.a, 'number', `${year}/${record.n}: invalid area`);
    }
  }
});

test('atlas land base map is valid JSON', () => {
  const land = JSON.parse(fs.readFileSync(path.join(atlas, 'land.json'), 'utf8'));
  assert.ok(Array.isArray(land) || typeof land === 'object');
});
