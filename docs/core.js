// RPG Portal — core logic (no DOM). Pure functions over a plain data object.
// Everything that can be derived (skill XP, stat XP, quest progress, totals) is
// computed from records, never stored, so numbers can't drift out of sync.

export const APP_VERSION = '0.9.1';
export const SCHEMA = 1;
export const STORAGE_KEY = 'rpgPortal';
export const PREV_KEY = 'rpgPortal.prev';

// ---------------------------------------------------------------- rules
export const RULES = {
  version: 2,
  tiers: {
    routine:   { label: 'Routine',   xp: 10,  needs: null,       hint: 'Normal practice or a small step.' },
    notable:   { label: 'Notable',   xp: 30,  needs: 'note',     hint: 'Something new or hard. Say what in one line.' },
    milestone: { label: 'Milestone', xp: 100, needs: 'evidence', hint: 'A real result you can point to. Needs evidence.' },
    life:      { label: 'Life event', xp: 1500, needs: 'evidence', hint: 'Rare and life-changing: an exam that opens doors, a new job, moving country. Counts for your character level only. Needs evidence.' },
  },
  practiceStep: 100,   // practice level n+1 needs 100·n more XP than level n
  duplicateHours: 24,
  changelog: [
    { version: 1, date: '2026-12-07', text: 'Three tiers replace the 0–100 score: Routine 10, Notable 30, Milestone 100. Time spent alone never adds XP. Custom amounts need a reason.' },
    { version: 2, date: '2026-12-08', text: 'Character level runs on a 1–100 life scale with a starting level. New tier: Life event 1,500 XP (rare, needs evidence, character level only, never auto-added).' },
  ],
};

// ---------------------------------------------------------------- utils
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const nowISO = () => new Date().toISOString();
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------- default data
export const CEFR = [
  { label: 'A1', desc: 'Basic phrases, introduce yourself.' },
  { label: 'A2', desc: 'Everyday tasks, simple exchanges.' },
  { label: 'B1', desc: 'Handle travel/work situations, describe experiences, give reasons.' },
  { label: 'B2', desc: 'Fluent with native speakers on most topics; understand complex texts.' },
  { label: 'C1', desc: 'Flexible, effective use for social, academic and professional purposes.' },
  { label: 'C2', desc: 'Understand virtually everything; express yourself precisely.' },
];

export const CLAUDE_LADDER = [
  { label: 'L1 Casual user', desc: 'Asks questions, takes single answers.' },
  { label: 'L2 Effective prompter', desc: 'Gives context and constraints, iterates, checks answers.' },
  { label: 'L3 Project director', desc: 'Runs multi-session projects with clear briefs and handoffs, sets principles, demands honesty and verification.' },
  { label: 'L4 Tool-assisted builder', desc: 'Uses Claude Code, skills, plugins and connectors to ship working software or workflows; can judge and steer the output.' },
  { label: 'L5 System designer', desc: 'Builds own skills, agents and automations or uses the API; tests reliability.' },
  { label: 'L6 Expert', desc: 'Designs robust AI systems others rely on; evaluates and teaches.' },
];

export const STAT_DEFS = [
  { id: 'mind',   name: 'Mind',   icon: '🧠', covers: 'learning, reasoning, focus and self-discipline' },
  { id: 'body',   name: 'Body',   icon: '💪', covers: 'sleep, movement and fitness, energy, health habits, wellbeing' },
  { id: 'craft',  name: 'Craft',  icon: '🛠️', covers: 'making things, technical and creative' },
  { id: 'social', name: 'Social', icon: '🗣️', covers: 'communication, relationships, languages in use' },
  { id: 'career', name: 'Career', icon: '💼', covers: 'work, employable skills, income, professional direction' },
];

// A blank start: nothing personal lives in the (public) code. The interview + import fills it.
export function defaultData() {
  const t = nowISO();
  const stats = STAT_DEFS.map(s => ({ id: s.id, name: s.name, icon: s.icon, note: 'Not assessed yet.', confidence: 'Not assessed', history: [] }));
  const q = {
    id: uid(), name: 'Get RPG Portal onto my phone', type: 'Main', status: 'Active', parentId: null, required: false,
    description: 'The app opens from my home screen, saves reliably, and I have a backup.', deadline: '', manualProgress: 0,
    objectives: ['Add RPG Portal to my Home Screen', 'Do the first assessment round', 'Make the first backup']
      .map(text => ({ id: uid(), text, done: false })),
    createdAt: t, completedAt: null,
  };
  return {
    app: 'rpg-portal', schema: SCHEMA, createdAt: t, updatedAt: t,
    settings: { name: '', currency: '', autoApproveRoutine: true, rustyDays: 30, lastBackupAt: null, quick: [], weekTarget: 5, avatar: { id: 'hero', skin: 1 }, startLevel: 1, startReason: '' },
    stats, skills: [], quests: [q], logs: [], assessments: [],
    inventory: { cash: 0, items: [], tx: [] },
  };
}

// ---------------------------------------------------------------- load / migrate / validate
export function validate(d) {
  const errs = [];
  if (!d || typeof d !== 'object') return ['Not an object'];
  if (d.app !== 'rpg-portal') errs.push('Not RPG Portal data');
  if (!Number.isInteger(d.schema)) errs.push('Missing schema version');
  if (d.schema > SCHEMA) errs.push(`Made by a newer version (schema ${d.schema})`);
  for (const k of ['stats', 'skills', 'quests', 'logs']) if (!Array.isArray(d[k])) errs.push(`Missing ${k}`);
  if (!d.inventory || !Array.isArray(d.inventory.items) || !Array.isArray(d.inventory.tx)) errs.push('Missing inventory');
  if (!d.settings) errs.push('Missing settings');
  return errs;
}

// Bring any known older shape up to the current schema. Never deletes information.
export function migrate(d) {
  if (d && d.app === 'rpg-portal') {
    // schema 1 is current; fields added later in schema 1 get defaults here.
    if (!Array.isArray(d.assessments)) d.assessments = [];
    for (const st of d.stats || []) if (!Array.isArray(st.history)) st.history = [];
    if (d.settings && !Array.isArray(d.settings.quick)) d.settings.quick = [];
    if (d.settings && !Number.isFinite(d.settings.weekTarget)) d.settings.weekTarget = 5;
    if (d.settings && !d.settings.avatar) d.settings.avatar = { id: 'wizard', skin: 1 }; // the old 🧙
    if (d.settings && !Number.isInteger(d.settings.startLevel)) { d.settings.startLevel = 1; d.settings.startReason = d.settings.startReason || ''; }
    // future: if (d.schema === 1) { ...; d.schema = 2 }
    return d;
  }
  // V0.3 shape (key rpgPortalV03) or V0.1/V0.2 inventory-only shape
  const base = defaultData();
  if (!d) return base;
  const inv = d.inventory || (Array.isArray(d.items) ? d : null);
  if (inv) {
    base.inventory.cash = num(inv.cash);
    base.inventory.items = (inv.items || []).map(i => ({
      id: uid(), name: String(i.name || 'Item'), category: i.category || '', qty: Math.max(1, num(i.qty, 1)),
      value: Math.max(0, num(i.value)), purchase: num(i.purchase), acquired: i.acquired || '',
      condition: i.condition === '' || i.condition == null ? '' : num(i.condition), rarity: i.rarity || '',
      status: ['Owned', 'Sold', 'Lost', 'Given Away'].includes(i.status) ? i.status : 'Owned', notes: i.notes || '',
    }));
  }
  if (d.profile && d.profile.name) base.settings.name = d.profile.name;
  // V0.3 skills & logs carried over; their XP is kept as a legacy record under rules v0.
  const idMap = {};
  for (const s of d.skills || []) {
    const id = uid(); idMap[s.id] = id;
    if (base.skills.some(b => norm(b.name) === norm(s.name))) { idMap[s.id] = base.skills.find(b => norm(b.name) === norm(s.name)).id; continue; }
    base.skills.push({ id, name: s.name, icon: '⭐', createdAt: nowISO(), archived: false, weights: { mind: 100 }, ladder: [], proven: null, provenHistory: [], goals: [], legacyNote: s.description || '' });
  }
  const qMap = {};
  for (const q of d.quests || []) {
    const id = uid(); qMap[q.id] = id;
    base.quests.push({ id, name: q.name, type: q.type === 'Side' ? 'Side' : 'Main', status: q.status || 'Planned', parentId: null, required: false, description: q.description || '', deadline: '', manualProgress: num(q.progress), objectives: [], createdAt: nowISO(), completedAt: q.status === 'Completed' ? nowISO() : null });
  }
  for (const l of d.logs || []) {
    base.logs.push({ id: uid(), date: l.date || nowISO(), text: l.description || '', tier: 'legacy', xp: l.approved ? num(l.xp) : 0, status: l.approved ? 'approved' : 'none', skillIds: l.skillId && idMap[l.skillId] ? [idMap[l.skillId]] : [], questId: l.questId ? qMap[l.questId] || null : null, note: '', evidence: l.evidence || '', rulesVersion: 0, reason: 'Imported from V0.3 (old formula)', corrections: [] });
  }
  return base;
}

// Reads storage defensively. `store` is a localStorage-like object.
// Returns { data, source: 'main'|'prev'|'legacy'|'new', problem? }
export function loadFrom(store) {
  const tryParse = raw => { try { const d = JSON.parse(raw); const m = migrate(d); return validate(m).length ? null : m; } catch { return null; } };
  const mainRaw = store.getItem(STORAGE_KEY);
  if (mainRaw) {
    const d = tryParse(mainRaw);
    if (d) return { data: d, source: 'main' };
    const prev = store.getItem(PREV_KEY) && tryParse(store.getItem(PREV_KEY));
    try { store.setItem(STORAGE_KEY + '.damaged.' + Date.now(), mainRaw); } catch {}
    if (prev) return { data: prev, source: 'prev', problem: 'Saved data was damaged. Restored the last good copy; the damaged copy was kept aside.' };
    return { data: defaultData(), source: 'new', problem: 'Saved data was damaged and no good copy was found. It was kept aside; restore a backup from Settings.' };
  }
  for (const k of ['rpgPortalV03', 'lifeRpgInventoryV02', 'lifeRpgInventoryV01']) {
    const raw = store.getItem(k);
    if (!raw) continue;
    try { return { data: migrate(JSON.parse(raw)), source: 'legacy', problem: `Brought over your data from the old version (${k}). The old copy was left untouched.` }; } catch {}
  }
  return { data: defaultData(), source: 'new' };
}

export function saveTo(store, data) {
  data.updatedAt = nowISO();
  const raw = JSON.stringify(data);
  store.setItem(STORAGE_KEY, raw);
  // Only refresh the safety copy once the main write reads back intact,
  // so a failed/partial write can never overwrite the last good copy.
  const back = store.getItem(STORAGE_KEY);
  if (back === raw) store.setItem(PREV_KEY, raw);
}

// ---------------------------------------------------------------- backup
export function makeBackup(data) {
  return { format: 'rpg-portal-backup', appVersion: APP_VERSION, schema: data.schema, exportedAt: nowISO(), data };
}
export function readBackup(text) {
  let obj;
  try { obj = JSON.parse(text); } catch { return { error: 'This file is not valid JSON.' }; }
  const raw = obj && obj.format === 'rpg-portal-backup' ? obj.data : obj; // also accept a bare data dump (e.g. V0.3 export)
  const looksKnown = raw && typeof raw === 'object' && (raw.app === 'rpg-portal' || (raw.inventory && Array.isArray(raw.inventory.items)) || Array.isArray(raw.items));
  if (!looksKnown) return { error: 'This file is not an RPG Portal backup.' };
  let data;
  try { data = migrate(JSON.parse(JSON.stringify(raw))); } catch { return { error: 'Could not read this backup.' }; }
  const errs = validate(data);
  if (errs.length) return { error: 'Backup check failed: ' + errs.join('; ') };
  return {
    data, exportedAt: obj.exportedAt || null,
    summary: { skills: data.skills.length, quests: data.quests.length, logs: data.logs.length, items: data.inventory.items.length, cash: data.inventory.cash },
  };
}

// ---------------------------------------------------------------- XP
export function proposeXP(tier) { return RULES.tiers[tier] ? RULES.tiers[tier].xp : 0; }

// Validates a log draft. Returns list of problems (empty = ok).
export function checkLog(draft) {
  const p = [];
  if (!norm(draft.text)) p.push('Describe what you did.');
  const t = RULES.tiers[draft.tier];
  if (!t) p.push('Choose a tier.');
  else {
    if (t.needs === 'note' && !norm(draft.note)) p.push('Notable needs a one-line note on what was new or hard.');
    if (t.needs === 'evidence' && !norm(draft.evidence)) p.push('Milestone needs evidence (a link, result, or what you can now show).');
    if (draft.xp != null && draft.xp !== t.xp && !norm(draft.reason)) p.push('A custom XP amount needs a reason.');
  }
  if (draft.xp != null && (!Number.isFinite(draft.xp) || draft.xp < 0 || draft.xp > 1000)) p.push('XP must be between 0 and 1000.');
  return p;
}

export function findDuplicate(data, draft, at = Date.now()) {
  const win = RULES.duplicateHours * 3600e3;
  const key = norm(draft.text), sk = [...(draft.skillIds || [])].sort().join(',');
  return data.logs.find(l => l.status !== 'voided' && norm(l.text) === key && [...l.skillIds].sort().join(',') === sk && Math.abs(at - Date.parse(l.date)) < win) || null;
}

// Status: routine + autoApprove -> approved; otherwise caller says approve now or leave pending.
export function addLog(data, draft, { approveNow = false } = {}) {
  const tier = draft.tier;
  const defXP = proposeXP(tier);
  const xp = draft.xp != null ? draft.xp : defXP;
  const auto = tier === 'routine' && data.settings.autoApproveRoutine && xp === defXP;
  const log = {
    id: uid(), date: draft.date || nowISO(), text: String(draft.text).trim(), tier, xp,
    status: auto || approveNow ? 'approved' : 'pending',
    skillIds: draft.skillIds || [], questId: draft.questId || null,
    note: draft.note || '', evidence: draft.evidence || '', rulesVersion: RULES.version,
    reason: xp === defXP ? `${RULES.tiers[tier].label} = ${defXP} XP (rules v${RULES.version})` : `Custom ${xp} XP: ${draft.reason}`,
    corrections: [], kind: draft.kind || 'activity',
  };
  if (draft.quickId) log.quickId = draft.quickId;
  data.logs.unshift(log);
  return log;
}

export function approveLog(data, id) { const l = data.logs.find(x => x.id === id); if (l && l.status === 'pending') l.status = 'approved'; return l; }
export function rejectLog(data, id, reason = '') {
  const l = data.logs.find(x => x.id === id);
  if (l && l.status === 'pending') { l.status = 'rejected'; l.corrections.push({ date: nowISO(), change: 'rejected', reason }); }
  return l;
}
// Corrections keep the original values in history.
export function correctLog(data, id, changes, reason) {
  const l = data.logs.find(x => x.id === id);
  if (!l) return null;
  if (!norm(reason)) throw new Error('A correction needs a reason.');
  const before = { xp: l.xp, tier: l.tier, skillIds: [...l.skillIds], questId: l.questId, text: l.text };
  Object.assign(l, changes);
  l.corrections.push({ date: nowISO(), before, after: changes, reason, rulesVersion: RULES.version });
  return l;
}
export function voidLog(data, id, reason) {
  const l = data.logs.find(x => x.id === id);
  if (!l) return null;
  l.corrections.push({ date: nowISO(), change: 'voided', before: { status: l.status, xp: l.xp }, reason: reason || 'Removed' });
  l.status = 'voided';
  return l;
}

const counted = l => l.status === 'approved';
export function characterXP(data) { return data.logs.filter(counted).reduce((a, l) => a + l.xp, 0); }
export function xpSince(data, sinceMs) { return data.logs.filter(l => counted(l) && Date.parse(l.date) >= sinceMs).reduce((a, l) => a + l.xp, 0); }
// Life events move your character, not a skill's practice level.
export function skillXP(data, skillId) { return data.logs.filter(l => counted(l) && l.tier !== 'life' && l.skillIds.includes(skillId)).reduce((a, l) => a + l.xp, 0); }

// Practice level: L1 at 0, L2 at 100, L3 at 300, L4 at 600 ... (step grows by 100 each level)
export function practiceLevel(xp) {
  let lvl = 1, need = 0;
  while (xp >= need + RULES.practiceStep * lvl) { need += RULES.practiceStep * lvl; lvl++; }
  const next = need + RULES.practiceStep * lvl;
  return { level: lvl, floor: need, next, pct: Math.round(((xp - need) / (next - need)) * 100) };
}

// Character level on a 1–100 life scale. Level n+1 needs 150·n more XP than level n
// (L2 at 150, L10 at 6,750, L30 at 65,250, L50 at 183,750, L100 at 742,500).
// You can start above Level 1 (a life assessment); earned XP stacks on top of that level's floor.
export const CHARACTER_STEP = 150;
export const MAX_LEVEL = 100;
export const levelFloor = n => (CHARACTER_STEP * n * (n - 1)) / 2;
export function characterLevel(xp, startLevel = 1) {
  const start = Math.min(MAX_LEVEL, Math.max(1, Math.floor(num(startLevel, 1))));
  const total = levelFloor(start) + Math.max(0, xp);
  let lvl = start;
  while (lvl < MAX_LEVEL && total >= levelFloor(lvl + 1)) lvl++;
  const floor = levelFloor(lvl), next = lvl < MAX_LEVEL ? levelFloor(lvl + 1) : floor;
  return { level: lvl, total, floor, next, toNext: next - total, perLevel: next - floor, pct: next > floor ? Math.round(((total - floor) / (next - floor)) * 100) : 100 };
}
export const lifeLevel = data => characterLevel(characterXP(data), data.settings.startLevel);

// The life scale: where a level sits in the real world. Light-hearted, a way to gauge, not a judgement.
export const RANKS = [
  [1, 'Wanderer', 'Nothing to your name yet'],
  [10, 'Settler', 'A roof, food and a basic income'],
  [20, 'Journeyman', 'A stable job and a few real skills'],
  [30, 'Adept', 'Qualified and multi-skilled, with a plan going somewhere'],
  [40, 'Veteran', 'An established professional, or a small business owner'],
  [50, 'Master', 'A senior manager or recognised specialist, financially comfortable'],
  [60, 'Champion', 'A respected expert, or wealthy, or locally influential'],
  [70, 'Lord', 'Influential in your country or industry'],
  [80, 'Grandmaster', 'A CEO, a national figure'],
  [90, 'Sovereign', 'World-class: global influence'],
  [100, 'Legend', 'President of the United States'],
];
export const rankOf = lvl => RANKS.filter(([l]) => lvl >= l).pop();
export const levelTitle = lvl => rankOf(lvl)[1];

// Recent pace: average XP per week over the last 4 weeks, and weeks to the next level at that pace.
export function pace(data, at = Date.now()) {
  const perWeek = Math.round(xpSince(data, at - 28 * 864e5) / 4);
  const lv = lifeLevel(data);
  return { perWeek, weeksToNext: perWeek > 0 ? Math.ceil(lv.toNext / perWeek) : null };
}

export function statXP(data, statId) {
  return Math.round(data.skills.filter(s => !s.archived).reduce((a, s) => a + skillXP(data, s.id) * (num(s.weights[statId]) / 100), 0));
}
export function weightsValid(w) {
  const vals = Object.values(w).map(Number);
  return vals.every(v => Number.isFinite(v) && v >= 0) && vals.reduce((a, b) => a + b, 0) === 100;
}

export function lastActivity(data, skillId) {
  const l = data.logs.find(x => x.status !== 'voided' && x.status !== 'rejected' && x.skillIds.includes(skillId));
  return l ? Date.parse(l.date) : null;
}
export function isRusty(data, skill, at = Date.now()) {
  const last = lastActivity(data, skill.id) ?? Date.parse(skill.createdAt);
  return at - last > data.settings.rustyDays * 864e5;
}

export function setProven(data, skillId, index, evidence) {
  const s = data.skills.find(x => x.id === skillId);
  if (!s) return null;
  if (index != null && !norm(evidence)) throw new Error('A proven level needs evidence.');
  s.proven = index == null ? null : { index, evidence, date: nowISO() };
  s.provenHistory = s.provenHistory || [];
  s.provenHistory.push({ index, evidence: evidence || '', date: nowISO() });
  return s;
}

// ---------------------------------------------------------------- quests
export const children = (data, id) => data.quests.filter(q => q.parentId === id);
export function questProgress(data, q) {
  const kids = children(data, q.id).filter(k => k.status !== 'Abandoned');
  const total = q.objectives.length + kids.length;
  if (!total) return q.status === 'Completed' ? 100 : Math.max(0, Math.min(100, num(q.manualProgress)));
  const done = q.objectives.filter(o => o.done).length + kids.filter(k => k.status === 'Completed').length;
  return Math.round((done / total) * 100);
}
export function blockers(data, q) {
  return children(data, q.id).filter(k => k.required && k.status !== 'Completed');
}
export function completeQuest(data, id) {
  const q = data.quests.find(x => x.id === id);
  if (!q) throw new Error('Quest not found');
  const b = blockers(data, q);
  if (b.length) throw new Error('Finish required sub-quests first: ' + b.map(x => x.name).join(', '));
  q.status = 'Completed'; q.completedAt = nowISO();
  return q;
}
export function descendants(data, id) {
  const out = [];
  for (const c of children(data, id)) out.push(c, ...descendants(data, c.id));
  return out;
}
export function deleteQuest(data, id) {
  const gone = new Set([id, ...descendants(data, id).map(q => q.id)]);
  data.quests = data.quests.filter(q => !gone.has(q.id));
  for (const l of data.logs) if (gone.has(l.questId)) l.questId = null;
  return gone.size;
}
export function canParent(data, id, parentId) {
  if (!parentId) return true;
  if (parentId === id) return false;
  return !descendants(data, id).some(q => q.id === parentId);
}

// ---------------------------------------------------------------- inventory
export function itemValueTotal(data) {
  return data.inventory.items.filter(i => i.status === 'Owned').reduce((a, i) => a + num(i.value) * num(i.qty, 1), 0);
}
export function totalAssets(data) { return num(data.inventory.cash) + itemValueTotal(data); }

function tx(data, t) { const r = { id: uid(), date: nowISO(), ...t }; data.inventory.tx.unshift(r); return r; }

export function setCash(data, amount, note = '') {
  amount = num(amount, NaN);
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Cash must be 0 or more.');
  const before = num(data.inventory.cash);
  data.inventory.cash = amount;
  return tx(data, { type: 'cash', amount: amount - before, cashBefore: before, cashAfter: amount, note });
}

export function addItem(data, item) {
  const it = { id: uid(), name: '', category: '', qty: 1, value: 0, purchase: 0, acquired: '', condition: '', rarity: '', status: 'Owned', notes: '', ...item };
  it.name = String(it.name).trim();
  if (!it.name) throw new Error('Give the item a name.');
  it.qty = Math.max(1, Math.floor(num(it.qty, 1)));
  it.value = Math.max(0, num(it.value));
  data.inventory.items.push(it);
  tx(data, { type: 'add', itemId: it.id, itemName: it.name, qty: it.qty, value: it.value });
  return it;
}

// Sell `qty` units for a total `amount`. Partial sales split the record so history stays exact.
export function sellItem(data, itemId, qty, amount) {
  const it = data.inventory.items.find(i => i.id === itemId);
  if (!it || it.status !== 'Owned') throw new Error('Item is not owned.');
  qty = Math.floor(num(qty, NaN)); amount = num(amount, NaN);
  if (!(qty >= 1 && qty <= it.qty)) throw new Error(`Quantity must be 1–${it.qty}.`);
  if (!(amount >= 0)) throw new Error('Sale amount must be 0 or more.');
  const before = num(data.inventory.cash);
  let soldRec = it;
  if (qty < it.qty) {
    it.qty -= qty;
    soldRec = { ...it, id: uid(), qty, status: 'Sold' };
    data.inventory.items.push(soldRec);
  } else it.status = 'Sold';
  soldRec.soldFor = amount; soldRec.soldAt = nowISO();
  data.inventory.cash = before + amount;
  return tx(data, { type: 'sale', itemId: soldRec.id, itemName: it.name, qty, amount, cashBefore: before, cashAfter: data.inventory.cash });
}

export function disposeItem(data, itemId, status, qty) {
  if (!['Lost', 'Given Away'].includes(status)) throw new Error('Bad status');
  const it = data.inventory.items.find(i => i.id === itemId);
  if (!it || it.status !== 'Owned') throw new Error('Item is not owned.');
  qty = Math.floor(num(qty, it.qty));
  if (!(qty >= 1 && qty <= it.qty)) throw new Error(`Quantity must be 1–${it.qty}.`);
  let rec = it;
  if (qty < it.qty) { it.qty -= qty; rec = { ...it, id: uid(), qty, status }; data.inventory.items.push(rec); }
  else it.status = status;
  return tx(data, { type: status === 'Lost' ? 'lost' : 'given', itemId: rec.id, itemName: it.name, qty });
}

export function revalueItem(data, itemId, value) {
  const it = data.inventory.items.find(i => i.id === itemId);
  value = num(value, NaN);
  if (!it || !(value >= 0)) throw new Error('Enter a value of 0 or more.');
  const before = it.value; it.value = value;
  if (before !== value) tx(data, { type: 'revalue', itemId, itemName: it.name, before, after: value });
  return it;
}

export function deleteItem(data, itemId) {
  const it = data.inventory.items.find(i => i.id === itemId);
  if (!it) return null;
  data.inventory.items = data.inventory.items.filter(i => i.id !== itemId);
  tx(data, { type: 'delete', itemId, itemName: it.name, qty: it.qty, value: it.value });
  return it;
}

// ---------------------------------------------------------------- Ask-Claude prompt
export function claudePrompt(data, draft) {
  const sk = data.skills.filter(s => (draft.skillIds || []).includes(s.id));
  const lines = [
    'You are the Game Master for my RPG Portal, a real-life progression tracker. Be honest; do not exaggerate competence.',
    `Rules v${RULES.version}: Routine = ${RULES.tiers.routine.xp} XP (normal practice), Notable = ${RULES.tiers.notable.xp} XP (something new or hard), Milestone = ${RULES.tiers.milestone.xp} XP (a real result with evidence), Life event = ${RULES.tiers.life.xp} XP (rare, life-changing, with evidence). Time spent alone never adds XP.`,
    '',
    `Activity: ${draft.text || '(not written yet)'}`,
    draft.note ? `What was new/hard: ${draft.note}` : '',
    draft.evidence ? `Evidence: ${draft.evidence}` : '',
    ...sk.map(s => `Skill: ${s.name}${s.proven && s.ladder[s.proven.index] ? ` (proven level: ${s.ladder[s.proven.index].label})` : ''}${s.goals.length ? `; goals: ${s.goals.map(g => g.text + (g.done ? ' ✓' : '')).join('; ')}` : ''}`),
    '',
    'Answer in 3 short lines: 1) Tier (Routine/Notable/Milestone) 2) One-sentence reason 3) Whether this is evidence for a goal or proven level (only if clearly yes).',
  ];
  return lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}

// ---------------------------------------------------------------- assessment (voice interview → import)

// ---------------------------------------------------------------- Today panel (one-tap logs)
// A button: { id, emoji, label, skillIds, questId, days } — days are 0 (Sun) to 6 (Sat); empty = every day.
export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const localDay = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const live = l => l.status === 'approved' || l.status === 'pending';

export function cleanButton(data, b) {
  const days = [...new Set((b.days || []).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))].sort();
  return {
    id: b.id || uid(), emoji: String(b.emoji || '✅').trim().slice(0, 8) || '✅', label: String(b.label || '').trim().slice(0, 40),
    skillIds: (b.skillIds || []).filter(id => data.skills.some(s => s.id === id)),
    questId: b.questId && data.quests.some(q => q.id === b.questId) ? b.questId : null,
    days: days.length === 7 ? [] : days,
  };
}
export function quickLogToday(data, buttonId, at = Date.now()) {
  const today = localDay(at);
  return data.logs.find(l => l.quickId === buttonId && live(l) && localDay(l.date) === today) || null;
}
// Buttons shown today, each with today's log (or null).
export function quickToday(data, at = Date.now()) {
  const wd = new Date(at).getDay();
  return (data.settings.quick || []).filter(b => !b.days.length || b.days.includes(wd)).map(b => ({ ...b, log: quickLogToday(data, b.id, at) }));
}
// Tap: log it once for today, or undo today's log (kept in history as removed).
export function quickTap(data, buttonId, at = Date.now()) {
  const b = (data.settings.quick || []).find(x => x.id === buttonId);
  if (!b) throw new Error('That button no longer exists.');
  const done = quickLogToday(data, buttonId, at);
  if (done) { voidLog(data, done.id, 'Undone on the Today panel'); return { undone: true, log: done }; }
  const log = addLog(data, {
    text: b.label, tier: 'routine', date: new Date(at).toISOString(), kind: 'quick', quickId: b.id,
    skillIds: b.skillIds.filter(id => data.skills.some(s => s.id === id)),
    questId: b.questId && data.quests.some(q => q.id === b.questId) ? b.questId : null,
  }, { approveNow: true });
  return { undone: false, log };
}
const loggedDays = data => new Set(data.logs.filter(l => l.status === 'approved').map(l => localDay(l.date)));
// Days in a row with at least one counted log. Today only adds to it; not logging yet today doesn't break it.
export function streak(data, at = Date.now()) {
  const days = loggedDays(data);
  const d = new Date(at); d.setHours(12, 0, 0, 0);
  if (!days.has(localDay(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(localDay(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
// Days with a counted log this week (Monday to today).
export function daysThisWeek(data, at = Date.now()) {
  const days = loggedDays(data);
  const d = new Date(at); d.setHours(12, 0, 0, 0);
  const back = (d.getDay() + 6) % 7;
  let n = 0;
  for (let i = 0; i <= back; i++) { if (days.has(localDay(d))) n++; d.setDate(d.getDate() - 1); }
  return n;
}
const dayIndex = v => { if (Number.isInteger(v)) return v; const i = DAY_NAMES.findIndex(n => norm(v).startsWith(n.toLowerCase())); return i; };

export const CONFIDENCE = ['Not assessed', 'Low', 'Moderate', 'High'];
export const ASSESSMENT_ROUNDS = ['Start', 'Mind', 'Body', 'Craft', 'Social', 'Career', 'Languages', 'AI tools', 'Skills & quests'];
// Rounds done under their earlier names still count.
const ROUND_ALIASES = { Languages: ['German'], 'AI tools': ['Claude'] };
export const roundDone = (data, r) => (data.assessments || []).some(a => a.round === r || (ROUND_ALIASES[r] || []).includes(a.round));

export function parseAssessment(text) {
  const s = String(text || '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < a) return { error: 'No assessment code found. Paste the whole code block.' };
  let o;
  try { o = JSON.parse(s.slice(a, b + 1)); } catch { return { error: 'The code is incomplete or damaged. Ask Claude: "send the code again".' }; }
  if (!o || o.rpgPortalAssessment !== 1) return { error: 'This is not an RPG Portal assessment code.' };
  return { data: o };
}

const ladderFrom = l => l === 'cefr' ? CEFR : l === 'claude' ? CLAUDE_LADDER
  : Array.isArray(l) ? l.filter(x => x && x.label).map(x => ({ label: String(x.label).trim(), desc: String(x.desc || '').trim() })) : [];
export function findLevel(ladder, label) {
  const n = norm(label);
  if (!n) return -1;
  let i = ladder.findIndex(l => norm(l.label) === n);
  if (i < 0) i = ladder.findIndex(l => norm(l.label).split(' ')[0] === n.split(' ')[0]);
  return i;
}
const cleanWeights = (w, statIds) => {
  if (!w || typeof w !== 'object') return null;
  const out = {};
  for (const [k, v] of Object.entries(w)) { if (!statIds.includes(k)) return null; if (num(v) > 0) out[k] = Math.round(num(v)); }
  return weightsValid(out) ? out : null;
};

// Turns an assessment into a list of proposed changes. Nothing is changed here.
export function planAssessment(data, a) {
  const changes = [], warnings = [];
  const statIds = data.stats.map(s => s.id);
  const add = c => changes.push({ id: changes.length, ...c });

  const nm = a.profile && String(a.profile.name || '').trim();
  if (nm && nm !== data.settings.name) add({ kind: 'name', label: 'Your name', before: data.settings.name || '(not set)', after: nm });
  const sl = a.profile && a.profile.startLevel;
  if (sl !== undefined) {
    const lvl = Math.floor(Number(sl)), why = String((a.profile && a.profile.why) || '').trim();
    if (!(lvl >= 1 && lvl < MAX_LEVEL)) warnings.push(`Starting level "${sl}" skipped: it must be between 1 and ${MAX_LEVEL - 1}.`);
    else if (!why) warnings.push('Starting level skipped: it needs a short "why".');
    else if (lvl !== data.settings.startLevel) add({ kind: 'startLevel', label: 'Starting level', before: `Level ${data.settings.startLevel || 1}`, after: `Level ${lvl} · ${levelTitle(lvl)} (${why})`, level: lvl, why });
  }

  for (const s of a.stats || []) {
    const st = data.stats.find(x => x.id === norm(s.id) || norm(x.name) === norm(s.id || s.name));
    if (!st) { warnings.push(`Unknown stat "${s.id || s.name}" skipped.`); continue; }
    const note = String(s.note || '').trim();
    if (!note) continue;
    const confidence = CONFIDENCE.find(c => norm(c) === norm(s.confidence)) || 'Low';
    if (confidence === 'Not assessed') continue; // skipped in the interview: keep what's there
    if (note === st.note && confidence === st.confidence) continue;
    add({ kind: 'stat', statId: st.id, label: `${st.icon} ${st.name}`, before: `${st.note} (${st.confidence})`, after: `${note} (${confidence})`, note, confidence, evidence: String(s.evidence || '').trim() });
  }

  for (const k of a.skills || []) {
    const name = String(k.name || '').trim();
    if (!name) continue;
    const ex = data.skills.find(s => norm(s.name) === norm(name));
    const goals = (k.goals || []).map(g => String(g).trim()).filter(Boolean);
    const w = k.weights ? cleanWeights(k.weights, statIds) : null;
    if (k.weights && !w) warnings.push(`${name}: stat links didn't add up to 100, so they were left out.`);
    if (!ex) {
      const ladder = ladderFrom(k.ladder);
      let proven = null;
      if (k.proven && k.proven.level) {
        const i = findLevel(ladder, k.proven.level), ev = String(k.proven.evidence || '').trim();
        if (i >= 0 && ev) proven = { index: i, evidence: ev };
        else warnings.push(`${name}: proven level "${k.proven.level}" left unset (${i < 0 ? 'not on its level ladder' : 'no evidence given'}).`);
      }
      add({ kind: 'newSkill', label: `New skill: ${k.icon || '⭐'} ${name}`,
        after: [proven ? `Proven ${ladder[proven.index].label}` : 'No proven level yet', w ? Object.entries(w).map(([s, v]) => `${s} ${v}%`).join(', ') : 'Mind 100%', goals.length ? `${goals.length} goal(s)` : ''].filter(Boolean).join(' · '),
        skill: { name, icon: String(k.icon || '⭐').slice(0, 4), ladder, proven, weights: w || { mind: 100 }, goals } });
      continue;
    }
    if (k.proven && k.proven.level) {
      const i = findLevel(ex.ladder, k.proven.level), ev = String(k.proven.evidence || '').trim();
      if (i < 0) warnings.push(`${name}: level "${k.proven.level}" is not on its ladder.`);
      else if (!ev) warnings.push(`${name}: proven level needs evidence, so it was left as is.`);
      else if (!ex.proven || ex.proven.index !== i) add({ kind: 'proven', skillId: ex.id, label: `${ex.icon} ${ex.name}: proven level`, before: ex.proven ? ex.ladder[ex.proven.index]?.label : 'Not set', after: `${ex.ladder[i].label} (${ev})`, index: i, evidence: ev });
    }
    if (w && JSON.stringify(w) !== JSON.stringify(ex.weights)) add({ kind: 'weights', skillId: ex.id, label: `${ex.icon} ${ex.name}: stat links`, before: Object.entries(ex.weights).map(([s, v]) => `${s} ${v}%`).join(', '), after: Object.entries(w).map(([s, v]) => `${s} ${v}%`).join(', '), weights: w });
    const fresh = goals.filter(g => !ex.goals.some(x => norm(x.text) === norm(g)));
    if (fresh.length) add({ kind: 'goals', skillId: ex.id, label: `${ex.icon} ${ex.name}: new goals`, after: fresh.join(' · '), goals: fresh });
    for (const dg of k.doneGoals || []) {
      const g = ex.goals.find(x => norm(x.text) === norm(dg.text));
      const ev = String(dg.evidence || '').trim();
      if (!g) { warnings.push(`${name}: goal "${dg.text}" not found.`); continue; }
      if (g.done) continue;
      if (!ev) { warnings.push(`${name}: goal "${g.text}" needs evidence to be ticked.`); continue; }
      add({ kind: 'goalDone', skillId: ex.id, goalId: g.id, evidence: ev, label: `${ex.icon} ${ex.name}: goal reached`, after: `✓ ${g.text} (${ev})` });
    }
  }

  const STATUSES = ['Planned', 'Active', 'Completed', 'Abandoned'];
  const findQ = n => data.quests.find(x => norm(x.name) === norm(n));
  const inImport = n => (a.quests || []).some(x => norm(x.name) === norm(n));
  const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
  const sim = { quests: data.quests.map(x => ({ ...x })) }; // tracks moves made earlier in this same code
  for (const q of a.quests || []) {
    const name = String(q.name || '').trim();
    if (!name) continue;
    let parentName;
    if (q.parent !== undefined) {
      if (!q.parent) parentName = null;
      else if (findQ(q.parent) || inImport(q.parent)) parentName = String(q.parent);
      else warnings.push(`Quest "${name}": parent "${q.parent}" not found, so it stays where it is.`);
    }
    const ex = findQ(name);
    if (!ex) {
      const objectives = (q.objectives || []).map(o => String(o).trim()).filter(Boolean);
      add({ kind: 'newQuest', label: `New quest: ${name}`, after: [q.type === 'Side' ? 'Side' : 'Main', q.status === 'Active' ? 'Active' : 'Planned', objectives.length ? `${objectives.length} objective(s)` : '', q.deadline ? `due ${q.deadline}` : '', parentName ? `part of ${parentName}${q.required ? ' (required)' : ''}` : ''].filter(Boolean).join(' · '),
        quest: { name, type: q.type === 'Side' ? 'Side' : 'Main', status: q.status === 'Active' ? 'Active' : 'Planned', description: String(q.description || ''), deadline: isDate(q.deadline) ? q.deadline : '', objectives, parentName: parentName || null, required: !!(parentName && q.required) } });
      continue;
    }
    // update an existing quest
    const set = {}, lines = [];
    const status = STATUSES.find(s => norm(s) === norm(q.status));
    if (status && status !== ex.status) {
      const b = status === 'Completed' ? blockers(data, ex).filter(k => !(a.quests || []).some(x => norm(x.name) === norm(k.name) && norm(x.status) === 'completed')) : [];
      if (b.length) warnings.push(`"${ex.name}" can't be completed yet: ${b.map(x => x.name).join(', ')} must be done first.`);
      else { set.status = status; lines.push(`status ${ex.status} → ${status}`); }
    }
    if ((q.type === 'Main' || q.type === 'Side') && q.type !== ex.type) { set.type = q.type; lines.push(`${q.type} quest`); }
    if (q.deadline !== undefined && (q.deadline === '' || isDate(q.deadline)) && q.deadline !== (ex.deadline || '')) { set.deadline = q.deadline; lines.push(q.deadline ? `due ${q.deadline}` : 'no deadline'); }
    if (parentName !== undefined) {
      const p = parentName && findQ(parentName);
      if (p && !canParent(sim, ex.id, p.id)) warnings.push(`"${ex.name}" can't go under "${p.name}" (that would make a loop).`);
      else if ((p ? p.id : null) !== (ex.parentId || null) || (parentName && !p)) {
        set.parentName = parentName; lines.push(parentName ? `part of ${parentName}` : 'top level');
        const sq = sim.quests.find(x => x.id === ex.id); if (sq && (p || !parentName)) sq.parentId = p ? p.id : null;
      }
    }
    if (typeof q.required === 'boolean' && q.required !== !!ex.required) { set.required = q.required; lines.push(q.required ? 'required for its parent' : 'not required'); }
    const addObjectives = (q.addObjectives || []).map(o => String(o).trim()).filter(o => o && !ex.objectives.some(x => norm(x.text) === norm(o)));
    if (addObjectives.length) lines.push(`+ ${addObjectives.join(' · ')}`);
    const doneIds = [];
    for (const t of q.doneObjectives || []) {
      const o = ex.objectives.find(x => norm(x.text) === norm(t));
      if (!o) warnings.push(`"${ex.name}": objective "${t}" not found.`);
      else if (!o.done) { doneIds.push(o.id); lines.push(`✓ ${o.text}`); }
    }
    if (!lines.length) continue;
    add({ kind: 'questUpdate', questId: ex.id, label: `Quest: ${ex.name}`, after: lines.join(' · '), set, addObjectives, doneIds });
  }

  for (const l of a.logs || []) {
    const tier = Object.keys(RULES.tiers).find(t => norm(t) === norm(l.tier));
    const draft = { text: String(l.text || '').trim(), tier, note: String(l.note || ''), evidence: String(l.evidence || ''),
      skillNames: (l.skills || []).map(String), questName: l.quest ? String(l.quest) : null };
    const errs = checkLog(draft);
    if (errs.length) { warnings.push(`XP entry "${draft.text || '?'}" skipped: ${errs[0]}`); continue; }
    const unknown = draft.skillNames.filter(n => !data.skills.some(s => norm(s.name) === norm(n)) && !(a.skills || []).some(s => norm(s.name) === norm(n)));
    if (unknown.length) warnings.push(`XP entry "${draft.text}": unknown skill ${unknown.join(', ')} left out.`);
    draft.skillNames = draft.skillNames.filter(n => !unknown.includes(n));
    const known = draft.skillNames.map(n => data.skills.find(s => norm(s.name) === norm(n))).filter(Boolean).map(s => s.id);
    if (findDuplicate(data, { text: draft.text, skillIds: known })) { warnings.push(`XP entry "${draft.text}" looks like one already logged, so it was skipped.`); continue; }
    add({ kind: 'log', label: `XP: ${RULES.tiers[tier].label} +${RULES.tiers[tier].xp}`, after: `${draft.text}${draft.skillNames.length ? ' · ' + draft.skillNames.join(', ') : ''}${draft.questName ? ' · quest: ' + draft.questName : ''}`, draft });
  }

  if (Array.isArray(a.quick)) {
    const buttons = [];
    for (const b of a.quick) {
      const label = String(b.label || '').trim();
      if (!label) continue;
      const skillNames = (b.skills || []).map(String);
      const unknown = skillNames.filter(n => !data.skills.some(s => norm(s.name) === norm(n)) && !(a.skills || []).some(s => norm(s.name) === norm(n)));
      if (unknown.length) warnings.push(`Button "${label}": unknown skill ${unknown.join(', ')} left out.`);
      const questName = b.quest ? String(b.quest) : null;
      if (questName && !data.quests.some(q => norm(q.name) === norm(questName)) && !(a.quests || []).some(q => norm(q.name) === norm(questName))) warnings.push(`Button "${label}": quest "${questName}" not found, so it is left out.`);
      const days = (b.days || []).map(dayIndex).filter(i => i >= 0 && i <= 6);
      buttons.push({ emoji: String(b.emoji || '✅'), label, skillNames: skillNames.filter(n => !unknown.includes(n)), questName, days });
    }
    const same = JSON.stringify(buttons.map(b => [b.emoji, b.label])) === JSON.stringify((data.settings.quick || []).map(b => [b.emoji, b.label]));
    if (buttons.length && !same) add({ kind: 'quick', label: 'Today buttons', before: `${(data.settings.quick || []).length} button(s)`, after: buttons.map(b => `${b.emoji} ${b.label}${b.days.length && b.days.length < 7 ? ` (${b.days.map(i => DAY_NAMES[i]).join(', ')})` : ''}`).join(' · '), buttons });
  }
  return { changes, warnings };
}

// Applies the chosen changes and records the assessment in history.
export function applyAssessment(data, a, chosen) {
  const t = nowISO();
  for (const c of [...chosen].sort((x, y) => (x.kind === 'quick') - (y.kind === 'quick'))) {
    if (c.kind === 'name') data.settings.name = c.after;
    else if (c.kind === 'startLevel') { data.settings.startLevel = c.level; data.settings.startReason = c.why; }
    else if (c.kind === 'stat') {
      const st = data.stats.find(x => x.id === c.statId);
      st.history = st.history || [];
      st.history.push({ date: t, note: st.note, confidence: st.confidence });
      Object.assign(st, { note: c.note, confidence: c.confidence, evidence: c.evidence, assessedAt: t });
    } else if (c.kind === 'newSkill') {
      const k = c.skill;
      if (data.skills.some(s => norm(s.name) === norm(k.name))) continue;
      const s = { id: uid(), name: k.name, icon: k.icon, createdAt: t, archived: false, weights: k.weights, ladder: k.ladder,
        proven: k.proven ? { ...k.proven, date: t } : null, provenHistory: k.proven ? [{ ...k.proven, date: t, note: 'From assessment' }] : [],
        goals: k.goals.map(text => ({ id: uid(), text, done: false })) };
      data.skills.push(s);
    } else if (c.kind === 'proven') setProven(data, c.skillId, c.index, c.evidence);
    else if (c.kind === 'weights') data.skills.find(s => s.id === c.skillId).weights = c.weights;
    else if (c.kind === 'goals') data.skills.find(s => s.id === c.skillId).goals.push(...c.goals.map(text => ({ id: uid(), text, done: false })));
    else if (c.kind === 'goalDone') {
      const g = data.skills.find(s => s.id === c.skillId)?.goals.find(x => x.id === c.goalId);
      if (g) Object.assign(g, { done: true, evidence: c.evidence, date: t });
    }
    else if (c.kind === 'newQuest') {
      if (data.quests.some(x => norm(x.name) === norm(c.quest.name))) continue;
      const { parentName, ...rest } = c.quest;
      const p = parentName ? data.quests.find(x => norm(x.name) === norm(parentName)) : null;
      data.quests.push({ id: uid(), ...rest, parentId: p ? p.id : null, required: !!(p && rest.required), manualProgress: 0, createdAt: t, completedAt: null,
        objectives: rest.objectives.map(text => ({ id: uid(), text, done: false })) });
    }
    else if (c.kind === 'questUpdate') {
      const q = data.quests.find(x => x.id === c.questId);
      if (!q) continue;
      for (const o of q.objectives) if (c.doneIds.includes(o.id)) o.done = true;
      q.objectives.push(...c.addObjectives.map(text => ({ id: uid(), text, done: false })));
      const s = c.set;
      if (s.parentName !== undefined) {
        const p = s.parentName ? data.quests.find(x => norm(x.name) === norm(s.parentName)) : null;
        if (!p || canParent(data, q.id, p.id)) q.parentId = p ? p.id : null;
      }
      if (s.required !== undefined) q.required = s.required && !!q.parentId;
      if (s.type) q.type = s.type;
      if (s.deadline !== undefined) q.deadline = s.deadline;
      if (s.status === 'Completed') { try { completeQuest(data, q.id); } catch { /* blocked: leave status */ } }
      else if (s.status) { q.status = s.status; if (s.status !== 'Completed') q.completedAt = null; }
    }
    else if (c.kind === 'quick') {
      // runs after skills and quests in the same code exist; buttons with the same label keep their id (and today's taps)
      const old = data.settings.quick || [];
      data.settings.quick = c.buttons.map(b => {
        const prev = old.find(o => norm(o.label) === norm(b.label));
        const q = b.questName ? data.quests.find(x => norm(x.name) === norm(b.questName)) : null;
        return cleanButton(data, { id: prev && prev.id, emoji: b.emoji, label: b.label, days: b.days, questId: q && q.id,
          skillIds: b.skillNames.map(n => data.skills.find(s => norm(s.name) === norm(n))).filter(Boolean).map(s => s.id) });
      });
    }
    else if (c.kind === 'log') {
      const d = c.draft;
      const skillIds = d.skillNames.map(n => data.skills.find(s => norm(s.name) === norm(n))).filter(Boolean).map(s => s.id);
      const quest = d.questName ? data.quests.find(x => norm(x.name) === norm(d.questName)) : null;
      addLog(data, { text: d.text, tier: d.tier, note: d.note, evidence: d.evidence, skillIds, questId: quest ? quest.id : null, kind: 'import' }, { approveNow: true });
    }
  }
  data.assessments = data.assessments || [];
  data.assessments.unshift({ id: uid(), date: t, round: String(a.round || ''), summary: String(a.summary || ''), applied: chosen.map(c => c.label), source: 'Claude voice interview' });
  return data;
}

// The interviewer instructions you paste into the Claude app. Includes a snapshot of current data
// so each round builds on the last one. Contains only what is already on your phone.
export function interviewPrompt(data) {
  const snap = [
    `Name: ${data.settings.name || '(not set)'}`,
    `Starting level on the life scale: ${data.settings.startLevel || 1}${data.settings.startReason ? ` (${data.settings.startReason})` : ''}`,
    'Stats:', ...data.stats.map(s => `- ${s.id}: ${s.note} [${s.confidence}]`),
    'Skills:', ...(data.skills.filter(s => !s.archived).map(s => `- ${s.name}: proven ${s.proven && s.ladder[s.proven.index] ? s.ladder[s.proven.index].label : 'not set'}; goals: ${s.goals.map(g => g.text + (g.done ? ' (done)' : '')).join('; ') || 'none'}`)),
    ...(data.skills.length ? [] : ['- (none yet)']),
    'Quests:', ...data.quests.filter(q => !['Completed', 'Abandoned'].includes(q.status)).map(q => `- ${q.name} [${q.status}]`),
    'Rounds already done: ' + (ASSESSMENT_ROUNDS.filter(r => roundDone(data, r)).join(', ') || 'none'),
  ].join('\n');
  return `You are the assessment interviewer for RPG Portal, my personal real-life progression tracker. We talk by VOICE, so keep every turn short and natural.

GOAL: Through short interview rounds, build an honest picture of where I am now, then give me an import code for the app. Real life is the source of truth. Do not flatter, do not inflate, do not diagnose anything medical. A note you write is a starting impression, not a measurement.

ROUNDS (each about 5 to 10 minutes; I choose which one, or you suggest the next one not yet done):
${ASSESSMENT_ROUNDS.map((r, i) => `${i + 1}. ${r}`).join('\n')}
Start = who I am now, what is going on in my life, my main goals for the next months.
Stats: ${STAT_DEFS.map(s => `${s.name} = ${s.covers}`).join('; ')}.
Languages = for each language I speak or am learning, check my CEFR level (A1 to C2); skip if none. AI tools = how well I use AI assistants; use this ladder (as a skill named after the assistant I use most, e.g. Claude): ${CLAUDE_LADDER.map(l => `${l.label}: ${l.desc}`).join(' | ')}
Skills & quests = what I am actively learning or working toward, turned into skills (abilities) and quests (projects with an outcome).

METHOD (follow it every round):
1. Ask ONE question at a time. Max 6 main questions per round. Wait for my answer.
2. Order: (a) a recent concrete example: "Tell me about the last time you…"; (b) how often or how consistently; (c) the hardest version I have handled; (d) evidence: what could I show someone, a certificate, a result, a finished thing; (e) what someone who knows me would say; (f) what I want to improve.
3. At most one short follow-up, and only if an answer is vague. If I say "skip", move on without comment.
4. Never ask me to rate myself with numbers.
5. For languages and AI tools: ask "Could you…?" can-do checks for my current level and the level above, then ask for the last time I actually did it.
6. Confidence rules: High = several concrete, recent examples plus outside evidence. Moderate = concrete examples, no outside evidence. Low = vague, single or old examples. "Not assessed" = skipped.
7. A proven level needs outside evidence (an exam, a certificate, a finished project others can see, an assessment by a qualified person). If that evidence is missing, do NOT set a proven level; propose a goal that would prove it.
8. Goals must be things I could prove, e.g. "Pass a B2 exam", not "get better at Spanish".

END OF EACH ROUND: say in 2 or 3 sentences what you noted, then say: "Round done. Leave voice mode and type CODE." Never read code aloud.
When I type CODE: reply with ONLY one code block in exactly this JSON shape. Include only what this round covered; leave out anything else.
\`\`\`json
{"rpgPortalAssessment":1,"round":"Mind","summary":"one sentence",
 "profile":{"name":"only in the Start round"},
 "stats":[{"id":"mind","note":"1 to 2 plain sentences, observable facts","confidence":"Low|Moderate|High|Not assessed","evidence":"short"}],
 "skills":[{"name":"Spanish","icon":"🇪🇸","ladder":"cefr","proven":{"level":"A2","evidence":"A2 exam certificate 2024"},"weights":{"social":70,"mind":30},"goals":["Pass a B1 exam"]}],
 "quests":[{"name":"…","type":"Main|Side","status":"Active|Planned","description":"what done looks like","deadline":"YYYY-MM-DD or empty","objectives":["…"]}]}
\`\`\`
Optional, only when I report real progress on things the app already has: in "skills", "doneGoals":[{"text":"exact goal text","evidence":"…"}]; in "quests", use an existing quest's exact name with any of "status", "parent" (exact name of another quest, or null), "required" (true/false), "deadline", "addObjectives":[…], "doneObjectives":["exact objective text"]; and "logs":[{"text":"…","tier":"routine|notable|milestone|life","skills":["Spanish"],"quest":"exact quest name","note":"…","evidence":"…"}] for XP (notable needs a note, milestone and life need evidence; life = rare life-changing result like a new job or moving country). Only if I ask for one-tap buttons for my daily routine: "quick":[{"emoji":"🎧","label":"short action","skills":["Spanish"],"quest":"exact quest name","days":["Wed"]}] (days empty = every day; this replaces all buttons). Life scale: my character level runs from 1 to 100 (${RANKS.map(([l, t, d]) => `${l} ${t} = ${d}`).join('; ')}). In the "Skills & quests" round, or when I ask, place me on it light-heartedly and honestly from what you learned: "profile":{"startLevel":29,"why":"one short sentence"}. Never invent progress I didn't describe.
Rules for the code: stat ids are mind, body, craft, social, career. "ladder" is "cefr", "claude", a list like [{"label":"Beginner","desc":"…"}], or null. "weights" use stat ids and must add up to exactly 100. Omit "proven" unless rule 7 is met. Valid JSON only.

WHAT THE APP ALREADY KNOWS ABOUT ME (build on it, don't repeat it):
${snap}

Begin by greeting me in one sentence and asking which round I want, suggesting the first one not done yet.`;
}
