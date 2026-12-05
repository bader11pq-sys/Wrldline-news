import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(new URL('.', import.meta.url).pathname, '..');
const fail = [];
const note = (message) => console.log(`[history-validator] ${message}`);
const exists = (file) => fs.existsSync(path.join(root, file));

const entityFiles = ['history-entities-a.js','history-entities-b.js','history-entities-c.js','history-entities-d.js','history-entities-e.js','history-entities-f1.js','history-entities-f2.js','history-entities-g.js'];
const modules = ['history-data.js', ...entityFiles, 'history-events.js', 'history-learning.js', 'history-studies-data.js'];
const context = vm.createContext({ window: {} });
for (const file of modules) {
  if (!exists(file)) fail.push(`missing module: ${file}`);
  else vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
}
const H = context.window.WL_HISTORY;
const studies = context.window.WL_HISTORY_STUDIES;
if (!H) fail.push('WL_HISTORY was not initialized');
if (!studies) fail.push('WL_HISTORY_STUDIES was not initialized');

const entities = H?.entities || [];
const byId = new Map(entities.map((entity) => [entity.id, entity]));
if (byId.size !== entities.length) fail.push('duplicate entity id');
for (const entity of entities) {
  for (const field of ['id','name','en','region','type','summary','facts','timeline','sources','connections']) {
    if (entity[field] === undefined || entity[field] === null) fail.push(`${entity.id || '<unknown>'}: missing ${field}`);
  }
  for (const connection of entity.connections || []) {
    if (!byId.has(connection.id)) fail.push(`${entity.id}: unknown connection ${connection.id}`);
  }
  for (const source of entity.sources || []) {
    try { if (new URL(source.url).protocol !== 'https:') fail.push(`${entity.id}: non-HTTPS source`); }
    catch { fail.push(`${entity.id}: invalid source URL`); }
  }
}

const quizCounts = new Map();
for (const quiz of H?.quizzes || []) {
  if (!Array.isArray(quiz.options) || quiz.options.length < 2) fail.push('quiz without at least two options');
  if (!Number.isInteger(quiz.answer) || quiz.answer < 0 || quiz.answer >= (quiz.options?.length || 0)) fail.push(`invalid quiz answer: ${quiz.q || '<unknown>'}`);
  quizCounts.set(quiz.answer, (quizCounts.get(quiz.answer) || 0) + 1);
}
if ((H?.quizzes || []).length >= 4 && quizCounts.size < 3) fail.push('quiz answers are concentrated in fewer than three option positions');

const events = H?.events || [];
const eventIds = new Set();
for (const event of events) {
  if (!event.id) fail.push(`event without id: ${event.title || event.label}`);
  else if (eventIds.has(event.id)) fail.push(`duplicate event id: ${event.id}`);
  else eventIds.add(event.id);
  if (event.entity && !byId.has(event.entity)) fail.push(`event ${event.id || event.title}: unknown entity ${event.entity}`);
}

const studyIds = new Set((studies?.studies || []).map((study) => study.id));
for (const study of studies?.studies || []) {
  for (const entityId of study.entities || []) if (!byId.has(entityId)) fail.push(`study ${study.id}: unknown entity ${entityId}`);
  for (const section of study.sections || []) for (const ref of section[2] || []) {
    if (!studies.sources?.[ref]) fail.push(`study ${study.id}: unknown source ref ${ref}`);
  }
}

const pages = ['history.html','history-explore.html','history-dossier.html','history-compare.html','history-atlas.html','history-library.html','history-studies.html'];
for (const page of pages) {
  if (!exists(page)) { fail.push(`missing page: ${page}`); continue; }
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  for (const src of [...html.matchAll(/<(?:script|link)[^>]+(?:src|href)=["']([^"']+)["']/gi)].map((match) => match[1])) {
    if (!src.startsWith('.') && !src.startsWith('/')) continue;
    const local = src.split('?')[0].split('#')[0].replace(/^\//, '');
    if (local && !exists(local)) fail.push(`${page}: missing local asset ${local}`);
  }
}

const atlasIndexPath = path.join(root, 'atlas-data/index.json');
if (!fs.existsSync(atlasIndexPath)) fail.push('missing atlas-data/index.json');
else {
  const index = JSON.parse(fs.readFileSync(atlasIndexPath, 'utf8'));
  for (const year of index.years || []) if (!fs.existsSync(path.join(root, 'atlas-data', `${year}.json`))) fail.push(`atlas missing year ${year}`);
}

note(`entities=${entities.length} events=${events.length} eventIds=${eventIds.size} studies=${studyIds.size} quizzes=${H?.quizzes?.length || 0} answerPositions=${quizCounts.size}`);
if (fail.length) {
  console.error(fail.map((item) => `- ${item}`).join('\n'));
  process.exit(1);
}
note('PASS: schema presence, entity connections, event ids, study refs, page assets, and atlas index');
