import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../docs/core.js';

const memStore = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), keys: () => [...m.keys()] }; };

const SAMPLE = {
  rpgPortalAssessment: 1, round: 'Start', summary: 'test',
  profile: { name: 'Tester' },
  stats: [{ id: 'social', note: 'Explains things clearly.', confidence: 'Moderate', evidence: 'ex' }, { id: 'body', note: 'Skipped.', confidence: 'Not assessed' }],
  skills: [
    { name: 'German', icon: '🇩🇪', ladder: 'cefr', proven: { level: 'B1', evidence: 'B1 certificate' }, weights: { social: 70, mind: 30 }, goals: ['Pass a B2 exam'] },
    { name: 'Claude', icon: '✨', ladder: 'claude', proven: { level: 'L3', evidence: 'Wrote a project brief' }, weights: { craft: 50, mind: 30, career: 20 }, goals: [] },
  ],
  quests: [{ name: 'Pass B2', type: 'Main', status: 'Active', objectives: ['Book exam'] }],
};
// Fresh data + the sample assessment applied (German first, then Claude).
const seeded = () => { const d = C.defaultData(); C.applyAssessment(d, SAMPLE, C.planAssessment(d, SAMPLE).changes); return d; };

test('fresh start is blank: no personal data, five stats, starter quest', () => {
  const { data, source } = C.loadFrom(memStore());
  assert.equal(source, 'new');
  assert.deepEqual(data.stats.map(s => s.id), ['mind', 'body', 'craft', 'social', 'career']);
  assert.equal(data.settings.name, '');
  assert.equal(data.skills.length, 0);
  assert.ok(data.stats.every(s => s.confidence === 'Not assessed'));
  assert.equal(C.validate(data).length, 0);
});

test('save keeps previous good copy; damaged main falls back to it', () => {
  const st = memStore();
  const d = C.defaultData(); C.saveTo(st, d);
  d.settings.name = 'Second'; C.saveTo(st, d);
  st.setItem(C.STORAGE_KEY, '{"broken');
  const r = C.loadFrom(st);
  assert.equal(r.source, 'prev');
  assert.equal(r.data.settings.name, 'Second', 'safety copy is the latest save');
  assert.ok(r.problem);
  assert.ok(st.keys().some(k => k.startsWith(C.STORAGE_KEY + '.damaged.')), 'damaged copy kept aside');
});

test('damaged with no good copy still opens and reports problem', () => {
  const r = C.loadFrom(memStore({ [C.STORAGE_KEY]: 'nope' }));
  assert.equal(r.source, 'new'); assert.ok(r.problem);
});

test('migrates V0.3 data without losing inventory, skills, logs', () => {
  const v03 = { profile: { name: 'Tester' }, skills: [{ id: 1, name: 'Python', description: 'basics', xp: 56 }, { id: 2, name: 'german', xp: 10 }],
    quests: [{ id: 5, name: 'Portfolio', type: 'Main', status: 'Active', progress: 40 }],
    logs: [{ id: 9, date: '2026-10-01T10:00:00Z', description: 'Read tutorial', skillId: 1, questId: 5, xp: 28, approved: true }],
    inventory: { cash: 1000, items: [{ name: 'Phone', qty: 2, value: 1500, status: 'Owned' }, { name: 'Bike', value: 800, status: 'Sold' }] }, characterXP: 28 };
  const { data, source } = C.loadFrom(memStore({ rpgPortalV03: JSON.stringify(v03) }));
  assert.equal(source, 'legacy');
  assert.equal(C.totalAssets(data), 4000);
  const py = data.skills.find(s => s.name === 'Python');
  assert.equal(C.skillXP(data, py.id), 28);
  assert.equal(data.skills.filter(s => /german/i.test(s.name)).length, 1, 'no duplicate German');
  assert.equal(data.logs[0].rulesVersion, 0);
  assert.equal(C.questProgress(data, data.quests.find(q => q.name === 'Portfolio')), 40);
});

test('backup round-trip and rejects junk', () => {
  const d = C.defaultData(); C.setCash(d, 250);
  const r = C.readBackup(JSON.stringify(C.makeBackup(d)));
  assert.equal(r.error, undefined); assert.equal(r.data.inventory.cash, 250); assert.equal(r.summary.skills, 0);
  assert.ok(C.readBackup('not json').error);
  assert.ok(C.readBackup('{"format":"rpg-portal-backup","data":{"app":"x"}}').error);
  assert.ok(C.readBackup('{"hello":1}').error);
  assert.ok(C.readBackup('[]').error);
  const v03export = { profile: { name: 'A' }, skills: [], quests: [], logs: [], inventory: { cash: 5, items: [] } };
  assert.equal(C.readBackup(JSON.stringify(v03export)).data.inventory.cash, 5);
  const newer = { ...C.makeBackup(d) }; newer.data = { ...d, schema: 99 };
  assert.match(C.readBackup(JSON.stringify(newer)).error, /newer/);
});

test('XP tiers, auto-approve, approval, rules version', () => {
  const d = seeded(); const g = d.skills[0].id;
  const a = C.addLog(d, { text: 'Anki 20 min', tier: 'routine', skillIds: [g] });
  assert.equal(a.status, 'approved'); assert.equal(a.xp, 10); assert.equal(a.rulesVersion, C.RULES.version);
  const b = C.addLog(d, { text: 'First phone call in German', tier: 'notable', note: 'Never did a call', skillIds: [g] });
  assert.equal(b.status, 'pending');
  assert.equal(C.characterXP(d), 10);
  C.approveLog(d, b.id);
  assert.equal(C.skillXP(d, g), 40);
  d.settings.autoApproveRoutine = false;
  assert.equal(C.addLog(d, { text: 'x', tier: 'routine' }).status, 'pending');
});

test('checkLog enforces note, evidence, custom XP reason', () => {
  assert.ok(C.checkLog({ text: '', tier: 'routine' }).length);
  assert.equal(C.checkLog({ text: 'a', tier: 'routine' }).length, 0);
  assert.ok(C.checkLog({ text: 'a', tier: 'notable' }).length);
  assert.ok(C.checkLog({ text: 'a', tier: 'milestone', note: 'x' }).length);
  assert.equal(C.checkLog({ text: 'a', tier: 'milestone', evidence: 'cert' }).length, 0);
  assert.ok(C.checkLog({ text: 'a', tier: 'routine', xp: 50 }).length);
  assert.equal(C.checkLog({ text: 'a', tier: 'routine', xp: 50, reason: 'long session with a real result' }).length, 0);
});

test('duplicate detection within 24h only', () => {
  const d = seeded(); const g = d.skills[0].id;
  C.addLog(d, { text: 'Anki  session', tier: 'routine', skillIds: [g] });
  assert.ok(C.findDuplicate(d, { text: 'anki session', skillIds: [g] }));
  assert.equal(C.findDuplicate(d, { text: 'anki session', skillIds: [] }), null);
  assert.equal(C.findDuplicate(d, { text: 'anki session', skillIds: [g] }, Date.now() + 25 * 3600e3), null);
});

test('corrections keep history; void removes XP but keeps record', () => {
  const d = C.defaultData();
  const l = C.addLog(d, { text: 'x', tier: 'routine' });
  assert.throws(() => C.correctLog(d, l.id, { xp: 30 }, ''));
  C.correctLog(d, l.id, { xp: 30, tier: 'notable' }, 'Was harder than I logged');
  assert.equal(l.corrections[0].before.xp, 10);
  assert.equal(C.characterXP(d), 30);
  C.voidLog(d, l.id, 'Logged by mistake');
  assert.equal(C.characterXP(d), 0); assert.equal(d.logs.length, 1);
});

test('practice level curve', () => {
  assert.equal(C.practiceLevel(0).level, 1);
  assert.equal(C.practiceLevel(99).level, 1);
  assert.equal(C.practiceLevel(100).level, 2);
  assert.equal(C.practiceLevel(300).level, 3);
  assert.equal(C.practiceLevel(599).level, 3);
  assert.equal(C.practiceLevel(600).level, 4);
  assert.equal(C.practiceLevel(150).pct, 25);
});

test('stat XP follows weights', () => {
  const d = seeded(); const g = d.skills[0]; // social 70 mind 30
  C.addLog(d, { text: 'm', tier: 'milestone', evidence: 'e', skillIds: [g.id] }, { approveNow: true });
  assert.equal(C.statXP(d, 'social'), 70); assert.equal(C.statXP(d, 'mind'), 30); assert.equal(C.statXP(d, 'body'), 0);
  assert.equal(C.weightsValid({ a: 60, b: 30 }), false);
});

test('rusty after 30 days without activity, XP kept', () => {
  const d = seeded(); const g = d.skills[0];
  C.addLog(d, { text: 'x', tier: 'routine', skillIds: [g.id], date: new Date(Date.now() - 40 * 864e5).toISOString() });
  assert.equal(C.isRusty(d, g), true); assert.equal(C.skillXP(d, g.id), 10);
  C.addLog(d, { text: 'y', tier: 'routine', skillIds: [g.id] });
  assert.equal(C.isRusty(d, g), false);
});

test('proven level needs evidence and records history', () => {
  const d = seeded(); const g = d.skills[0];
  assert.throws(() => C.setProven(d, g.id, 3, ''));
  C.setProven(d, g.id, 3, 'B2 certificate');
  assert.equal(g.ladder[g.proven.index].label, 'B2'); assert.equal(g.provenHistory.length, 2);
});

test('quest progress from objectives + subquests; required blocks completion', () => {
  const d = C.defaultData(); const q = d.quests[0];
  q.objectives[0].done = true;
  assert.equal(C.questProgress(d, q), 33); // 1 of 3
  const sub = { id: 'sub', name: 'Sub', parentId: q.id, required: true, status: 'Active', objectives: [], manualProgress: 0 };
  d.quests.push(sub);
  assert.equal(C.questProgress(d, q), 25); // 1 of 4
  assert.throws(() => C.completeQuest(d, q.id), /Sub/);
  C.completeQuest(d, 'sub');
  C.completeQuest(d, q.id);
  assert.equal(q.status, 'Completed');
  assert.equal(C.canParent(d, q.id, 'sub'), false);
  assert.equal(C.deleteQuest(d, q.id), 2);
});

test('manual progress when no objectives', () => {
  const d = C.defaultData();
  const q = { id: 'm', name: 'M', parentId: null, status: 'Active', objectives: [], manualProgress: 45 };
  d.quests.push(q); assert.equal(C.questProgress(d, q), 45);
});

test('inventory totals, partial sale, full sale, dispose, revalue, delete', () => {
  const d = C.defaultData(); C.setCash(d, 1000);
  const phone = C.addItem(d, { name: 'Phone', qty: 3, value: 1500 });
  assert.equal(C.totalAssets(d), 5500);
  C.sellItem(d, phone.id, 1, 1200);
  assert.equal(phone.qty, 2); assert.equal(d.inventory.cash, 2200);
  assert.equal(C.itemValueTotal(d), 3000); assert.equal(C.totalAssets(d), 5200);
  const sold = d.inventory.items.find(i => i.status === 'Sold');
  assert.equal(sold.qty, 1); assert.equal(sold.soldFor, 1200);
  assert.throws(() => C.sellItem(d, phone.id, 5, 10));
  C.sellItem(d, phone.id, 2, 2000);
  assert.equal(phone.status, 'Sold'); assert.equal(C.itemValueTotal(d), 0); assert.equal(d.inventory.cash, 4200);
  assert.throws(() => C.sellItem(d, phone.id, 1, 1));
  const bike = C.addItem(d, { name: 'Bike', value: 800 });
  C.revalueItem(d, bike.id, 700); assert.equal(C.itemValueTotal(d), 700);
  C.disposeItem(d, bike.id, 'Lost'); assert.equal(C.itemValueTotal(d), 0); assert.equal(d.inventory.cash, 4200);
  assert.throws(() => C.addItem(d, { name: ' ' }));
  assert.throws(() => C.setCash(d, -5));
  const t = C.addItem(d, { name: 'Tmp', value: 5 }); C.deleteItem(d, t.id);
  assert.ok(d.inventory.tx.some(x => x.type === 'sale' && x.amount === 1200 && x.cashBefore === 1000));
  assert.ok(d.inventory.tx.some(x => x.type === 'delete'));
});

test('claude prompt includes rules and skill context', () => {
  const d = seeded();
  const p = C.claudePrompt(d, { text: 'Did a mock B2 exam', skillIds: [d.skills[0].id] });
  assert.match(p, /Rules v2/); assert.match(p, /proven level: B1/); assert.match(p, /mock B2/);
});

test('assessment: parse tolerates code fences and chatter; rejects junk', () => {
  assert.ok(C.parseAssessment('hello').error);
  assert.ok(C.parseAssessment('{"a":1}').error);
  assert.ok(C.parseAssessment('```json\n{"rpgPortalAssessment":1,"stats":[\n```').error);
  const r = C.parseAssessment('Here you go:\n```json\n' + JSON.stringify(SAMPLE) + '\n```\nGood luck!');
  assert.equal(r.data.round, 'Start');
});

test('assessment: plan proposes changes, applies only chosen ones, keeps history', () => {
  const d = C.defaultData();
  const { changes, warnings } = C.planAssessment(d, SAMPLE);
  assert.deepEqual(changes.map(c => c.kind), ['name', 'stat', 'newSkill', 'newSkill', 'newQuest']);
  assert.equal(warnings.length, 0);
  assert.equal(d.skills.length, 0, 'planning changes nothing');
  C.applyAssessment(d, SAMPLE, changes.filter(c => c.kind !== 'name'));
  assert.equal(d.settings.name, '');
  const social = d.stats.find(s => s.id === 'social');
  assert.equal(social.confidence, 'Moderate');
  assert.equal(social.history[0].confidence, 'Not assessed');
  const g = d.skills.find(s => s.name === 'German');
  assert.equal(g.ladder[g.proven.index].label, 'B1');
  assert.match(d.skills.find(s => s.name === 'Claude').ladder[1 + 1].label, /^L3/);
  assert.equal(d.skills.find(s => s.name === 'Claude').proven.index, 2);
  assert.equal(d.assessments[0].round, 'Start');
  assert.equal(d.assessments[0].applied.length, 4);
  // re-importing the same code proposes nothing new for skills/quests
  const again = C.planAssessment(d, SAMPLE);
  assert.deepEqual(again.changes.map(c => c.kind), ['name']);
  assert.equal(again.warnings.length, 0, 'unchanged quest is quietly skipped');
});

test('assessment: proven level without evidence or off-ladder is refused; bad weights dropped', () => {
  const d = seeded();
  const a = { rpgPortalAssessment: 1, round: 'German', skills: [
    { name: 'German', proven: { level: 'B2', evidence: '' } },
    { name: 'Python', ladder: null, proven: { level: 'Pro', evidence: 'x' }, weights: { craft: 50, mind: 30 }, goals: ['Build a web API'] },
    { name: 'claude', proven: { level: 'L4 Tool-assisted builder', evidence: 'Shipped RPG Portal' }, weights: { craft: 60, mind: 20, career: 20 }, goals: ['Pass a B2 exam'] },
  ], stats: [{ id: 'nonsense', note: 'x' }, { id: 'Body', note: 'Walks daily.', confidence: 'very high' }] };
  const { changes, warnings } = C.planAssessment(d, a);
  assert.ok(warnings.some(w => /needs evidence/.test(w)));
  assert.ok(warnings.some(w => /Python.*proven level/.test(w)));
  assert.ok(warnings.some(w => /Python: stat links/.test(w)));
  assert.ok(warnings.some(w => /Unknown stat/.test(w)));
  const body = changes.find(c => c.kind === 'stat');
  assert.equal(body.confidence, 'Low', 'unknown confidence falls back to Low');
  const py = changes.find(c => c.kind === 'newSkill');
  assert.deepEqual(py.skill.weights, { mind: 100 });
  assert.equal(py.skill.proven, null);
  const pv = changes.find(c => c.kind === 'proven');
  assert.equal(pv.index, 3);
  C.applyAssessment(d, a, changes);
  const cl = d.skills.find(s => s.name === 'Claude');
  assert.match(cl.ladder[cl.proven.index].label, /^L4/);
  assert.equal(cl.provenHistory.length, 2);
  assert.deepEqual(cl.weights, { craft: 60, mind: 20, career: 20 });
});

test('interview prompt contains method, rounds, JSON shape and a snapshot of current data', () => {
  const d = seeded();
  const p = C.interviewPrompt(d);
  for (const s of ['ONE question at a time', 'Never read code aloud', '"rpgPortalAssessment":1', 'German: proven B1', 'Rounds already done: Start', 'mind, body, craft, social, career'])
    assert.ok(p.includes(s), 'missing: ' + s);
  assert.ok(!C.interviewPrompt(C.defaultData()).includes('German: proven'));
});

test('import v2: update existing quests, tick goals and objectives, propose XP', () => {
  const d = seeded();
  C.addLog(d, { text: 'Old entry', tier: 'routine' });
  d.quests.push({ id: 'move', name: 'Move abroad', type: 'Main', status: 'Active', parentId: null, required: false, objectives: [{ id: 'o1', text: 'Send applications', done: false }], manualProgress: 0 });
  const starter = d.quests.find(q => q.name.startsWith('Get RPG'));
  d.skills.find(s => s.name === 'German').goals.push({ id: 'g9', text: 'Hold a call', done: false });
  const a = { rpgPortalAssessment: 1, round: 'Check-in',
    skills: [{ name: 'Claude', proven: { level: 'L4', evidence: 'public repo' } }, { name: 'German', doneGoals: [{ text: 'hold a call', evidence: 'Called the Ausländerbehörde' }, { text: 'Pass a B2 exam', evidence: '' }, { text: 'nope', evidence: 'x' }] }],
    quests: [
      { name: starter.name, status: 'Completed', doneObjectives: starter.objectives.map(o => o.text) },
      { name: 'Pass B2', status: 'Active', parent: 'Move abroad', required: true, deadline: '2027-04-30', addObjectives: ['Daily study log'], doneObjectives: ['Book exam', 'missing one'] },
      { name: 'Move abroad', parent: 'Pass B2' },
      { name: 'Move abroad', addObjectives: ['Get a work reference'], doneObjectives: ['Send applications'] },
      { name: 'Streak', type: 'Side', status: 'Active', parent: 'Pass B2', required: false, objectives: ['30 days'] },
      { name: 'Orphan', parent: 'Nowhere' },
    ],
    logs: [
      { text: 'Shipped RPG Portal with Claude Code', tier: 'milestone', skills: ['Claude', 'Ghost'], quest: starter.name, evidence: 'repo + live site' },
      { text: 'old entry', tier: 'routine' },
      { text: 'Notable without note', tier: 'notable' },
    ] };
  const { changes, warnings } = C.planAssessment(d, a);
  const kinds = changes.map(c => c.kind);
  assert.deepEqual(kinds, ['proven', 'goalDone', 'questUpdate', 'questUpdate', 'questUpdate', 'newQuest', 'newQuest', 'log']);
  for (const re of [/needs evidence to be ticked/, /goal "nope" not found/, /missing one/, /make a loop/, /parent "Nowhere"/, /Ghost/, /already logged/, /Notable needs a one-line note/])
    assert.ok(warnings.some(w => re.test(w)), 'missing warning ' + re);
  C.applyAssessment(d, a, changes);
  assert.equal(starter.status, 'Completed');
  const b2 = d.quests.find(q => q.name === 'Pass B2');
  assert.equal(b2.parentId, 'move'); assert.equal(b2.required, true); assert.equal(b2.deadline, '2027-04-30');
  assert.equal(b2.objectives.find(o => o.text === 'Book exam').done, true);
  assert.ok(b2.objectives.some(o => o.text === 'Daily study log'));
  const move = d.quests.find(q => q.id === 'move');
  assert.equal(move.parentId, null, 'loop refused');
  assert.equal(move.objectives[0].done, true); assert.ok(move.objectives.some(o => o.text === 'Get a work reference'));
  assert.equal(d.quests.find(q => q.name === 'Streak').parentId, b2.id);
  assert.ok(d.quests.some(q => q.name === 'Orphan' && q.parentId === null));
  assert.equal(d.skills.find(s => s.name === 'German').goals.find(g => g.id === 'g9').done, true);
  const cl = d.skills.find(s => s.name === 'Claude');
  assert.match(cl.ladder[cl.proven.index].label, /^L4/);
  const log = d.logs.find(l => l.text.startsWith('Shipped'));
  assert.equal(log.status, 'approved'); assert.equal(log.xp, 100); assert.deepEqual(log.skillIds, [cl.id]); assert.equal(log.questId, starter.id);
  assert.equal(C.skillXP(d, cl.id), 100);
});

test('import v2: completing a quest with an unfinished required sub-quest is refused', () => {
  const d = C.defaultData();
  d.quests.push({ id: 'p', name: 'Parent', status: 'Active', parentId: null, objectives: [], manualProgress: 0 }, { id: 'k', name: 'Kid', status: 'Active', parentId: 'p', required: true, objectives: [], manualProgress: 0 });
  let r = C.planAssessment(d, { rpgPortalAssessment: 1, quests: [{ name: 'Parent', status: 'Completed' }] });
  assert.equal(r.changes.length, 0); assert.ok(r.warnings[0].includes('Kid'));
  r = C.planAssessment(d, { rpgPortalAssessment: 1, quests: [{ name: 'Kid', status: 'Completed' }, { name: 'Parent', status: 'Completed' }] });
  assert.equal(r.changes.length, 2);
  C.applyAssessment(d, {}, r.changes);
  assert.equal(d.quests.find(q => q.id === 'p').status, 'Completed');
});

test('today buttons: import, one tap per day, undo, day filter, re-import keeps ids', () => {
  const d = seeded();
  const code = { rpgPortalAssessment: 1, round: 'Buttons', quick: [
    { emoji: '🎧', label: 'German listening', skills: ['German'], quest: 'Pass B2' },
    { emoji: '🗣', label: 'German conversation', skills: ['German', 'Nope'], days: ['Wed'] },
  ] };
  const plan = C.planAssessment(d, code);
  assert.equal(plan.changes.length, 1);
  assert.match(plan.warnings.join(), /Nope/);
  C.applyAssessment(d, code, plan.changes);
  assert.equal(d.settings.quick.length, 2);
  const german = d.skills.find(s => s.name === 'German');
  const [listen, talk] = d.settings.quick;
  assert.deepEqual(listen.skillIds, [german.id]);
  assert.equal(listen.questId, d.quests.find(q => q.name === 'Pass B2').id);
  assert.deepEqual(talk.days, [3]);

  const wed = new Date(2026, 11, 9, 9).getTime(), thu = new Date(2026, 11, 10, 9).getTime();
  assert.equal(C.quickToday(d, wed).length, 2);
  assert.equal(C.quickToday(d, thu).length, 1, 'conversation only on Wednesdays');

  const xp0 = C.characterXP(d);
  const r = C.quickTap(d, listen.id, wed);
  assert.equal(r.undone, false);
  assert.equal(r.log.status, 'approved');
  assert.equal(C.characterXP(d), xp0 + 10);
  assert.ok(C.quickToday(d, wed + 3600e3)[0].log, 'shows as done later that day');
  assert.equal(C.quickToday(d, thu)[0].log, null, 'fresh again the next day');
  assert.equal(C.quickTap(d, listen.id, wed + 60e3).undone, true, 'second tap undoes');
  assert.equal(C.characterXP(d), xp0);
  assert.equal(d.logs.find(l => l.id === r.log.id).status, 'voided', 'undo is kept in history');

  assert.equal(C.planAssessment(d, code).changes.length, 0, 're-import changes nothing');
  const code2 = { ...code, quick: [{ emoji: '🎧', label: 'German listening', skills: ['German'] }, { emoji: '🚲', label: 'Bike commute' }] };
  C.applyAssessment(d, code2, C.planAssessment(d, code2).changes);
  assert.equal(d.settings.quick[0].id, listen.id, 'same label keeps its id');
  assert.equal(d.settings.quick.length, 2);
});

test('streak and days this week count days with approved logs', () => {
  const d = seeded();
  d.settings.quick = [C.cleanButton(d, { emoji: '📚', label: 'Read' })];
  const id = d.settings.quick[0].id;
  const at = (day, h = 9) => new Date(2026, 11, day, h).getTime(); // Mon 7 Dec 2026 … Sun 13 Dec
  assert.equal(C.streak(d, at(9)), 0);
  C.quickTap(d, id, at(7)); C.quickTap(d, id, at(8));
  assert.equal(C.streak(d, at(9)), 2, 'not logged yet today: yesterday still counts');
  C.quickTap(d, id, at(9));
  assert.equal(C.streak(d, at(9, 22)), 3);
  assert.equal(C.daysThisWeek(d, at(9)), 3);
  assert.equal(C.streak(d, at(11)), 0, 'a missed day breaks it');
  assert.equal(C.daysThisWeek(d, at(14)), 0, 'new week starts Monday');
  C.quickTap(d, id, at(8, 10)); // undo Tuesday
  assert.equal(C.daysThisWeek(d, at(9)), 2);
});

test('older data gets empty buttons and a weekly target', () => {
  const d = C.defaultData(); delete d.settings.quick; delete d.settings.weekTarget;
  const m = C.migrate(d);
  assert.deepEqual(m.settings.quick, []);
  assert.equal(m.settings.weekTarget, 5);
});

test('character level: steps grow by 150, titles follow levels', () => {
  assert.deepEqual([0, 149, 150, 449, 450, 900, 1500].map(x => C.characterLevel(x).level), [1, 1, 2, 2, 3, 4, 5]);
  const l = C.characterLevel(200);
  assert.equal(l.next, 450); assert.equal(l.toNext, 250); assert.equal(l.pct, 17);
  assert.equal(C.levelTitle(1), 'Wanderer'); assert.equal(C.levelTitle(29), 'Journeyman'); assert.equal(C.levelTitle(30), 'Adept'); assert.equal(C.levelTitle(100), 'Legend');
  assert.deepEqual(C.defaultData().settings.avatar, { id: 'hero', skin: 1 });
  const old = C.defaultData(); delete old.settings.avatar;
  assert.equal(C.migrate(old).settings.avatar.id, 'wizard', 'existing users keep the wizard look');
});

test('evolving hero: one 32×32 look per rank, known colours, every eye style draws', async () => {
  const H = await import('../docs/hero.js');
  assert.deepEqual(H.LOOKS.map(l => l.level), C.RANKS.map(([l]) => l), 'one look per rank');
  assert.equal(H.lookFor(29).name, 'Journeyman'); assert.equal(H.lookFor(30).name, 'Adept'); assert.equal(H.lookFor(100).name, 'Legend');
  for (const look of H.LOOKS) for (const e of H.EYES) {
    const g = H.heroGrid(look, e.id);
    assert.equal(g.length, 32); assert.ok(g.every(r => r.length === 32));
    const svg = H.heroSVG(look, 0, 64, e.id);
    assert.ok(!svg.includes('undefined'), `${look.name}/${e.id}`);
    const cells = g.flat().filter(Boolean).length;
    const filled = (svg.match(/<rect/g) || []).length;
    assert.ok(filled > 50 && cells > 200, `${look.name} draws`);
  }
});

test('fresh start has nothing personal; old round names still count as done', () => {
  const d = C.defaultData();
  const text = JSON.stringify(d) + C.interviewPrompt(d);
  for (const w of ['iPhone', 'German', 'DH']) assert.ok(!text.includes(w), `fresh data/prompt mentions ${w}`);
  assert.equal(d.settings.currency, '');
  d.assessments = [{ round: 'German' }, { round: 'Claude' }];
  assert.ok(C.roundDone(d, 'Languages') && C.roundDone(d, 'AI tools'));
  assert.match(C.interviewPrompt(d), /Rounds already done: Languages, AI tools/);
});

test('life scale: starting level, XP stacks on top, Life events skip skills, import sets start', () => {
  const d = seeded();
  assert.equal(C.lifeLevel(d).level, 1);
  const code = { rpgPortalAssessment: 1, round: 'Life scale', profile: { startLevel: 29, why: 'Qualified, multi-skilled, plan to move abroad' } };
  const plan = C.planAssessment(d, code);
  assert.equal(plan.changes[0].kind, 'startLevel');
  C.applyAssessment(d, code, plan.changes);
  const lv = C.lifeLevel(d);
  assert.deepEqual([lv.level, lv.total, lv.perLevel, lv.toNext], [29, 60900, 4350, 4350]);
  assert.equal(C.planAssessment(d, code).changes.length, 0, 're-import changes nothing');
  assert.match(C.planAssessment(d, { profile: { startLevel: 40 } }).warnings.join(), /why/);
  const german = d.skills.find(s => s.name === 'German');
  const l = C.addLog(d, { text: 'Passed the B2 exam', tier: 'life', evidence: 'Certificate', skillIds: [german.id] });
  assert.equal(l.status, 'pending', 'life events are never auto-added');
  C.approveLog(d, l.id);
  assert.equal(C.skillXP(d, german.id), 0, 'life event does not inflate practice level');
  assert.equal(C.lifeLevel(d).total, 62400);
  assert.equal(C.characterLevel(10 ** 9, 1).level, 100, 'capped at 100');
  assert.match(C.interviewPrompt(d), /Starting level on the life scale: 29/);
});
