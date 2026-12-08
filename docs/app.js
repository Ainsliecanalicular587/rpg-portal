import * as C from './core.js';
import * as H from './hero.js';

// ------------------------------------------------------------ storage
const mem = new Map();
let store, storageProblem = '';
try { localStorage.setItem('rpgPortal.test', '1'); localStorage.removeItem('rpgPortal.test'); store = localStorage; }
catch { store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) }; storageProblem = 'This browser is blocking storage (private mode?). Nothing will be saved.'; }

const loaded = C.loadFrom(store);
let db = loaded.data;
let loadProblem = storageProblem || loaded.problem || '';
if (loaded.source === 'legacy' || loaded.source === 'prev' || loaded.source === 'new') { try { C.saveTo(store, db); } catch {} }

let route = 'home';
let updateWorker = null;
const ui = { items: { q: '', cat: '', status: 'Owned', sort: 'value' }, quests: 'Active', activity: 'All', showArchived: false };

// ------------------------------------------------------------ helpers
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n0 = v => Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
const COIN = `<img class="coin" alt="" src="data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8' shape-rendering='crispEdges'><path fill='#a47a1c' d='M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z'/><path fill='#ffd166' d='M2 1h4v1h1v4h-1v1h-4v-1h-1v-4h1z'/><path fill='#fff0b5' d='M2 2h1v1h-1zM2 3h1v2h-1z'/><path fill='#a47a1c' d='M4 2h1v4h-1z'/></svg>")}">`;
const money = v => `<span class="money">${COIN}${n0(v)} ${esc(db.settings.currency)}</span>`;
const day = iso => {
  if (!iso) return '';
  const d = new Date(iso), t = new Date(); const diff = Math.floor((new Date(t.toDateString()) - new Date(d.toDateString())) / 864e5);
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : diff < 7 ? `${diff} days ago` : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === t.getFullYear() ? undefined : 'numeric' });
};
const tierLabel = t => (C.RULES.tiers[t] ? C.RULES.tiers[t].label : t === 'legacy' ? 'Old formula' : t);
const skillName = id => { const s = db.skills.find(x => x.id === id); return s ? `${s.icon} ${s.name}` : '(removed skill)'; };
const questOf = id => db.quests.find(q => q.id === id);
const val = id => { const e = document.getElementById(id); return e ? e.value : ''; };

const EYES = 'dot'; // the user's pick: Simple
const avatarSVG = (px = 64, level = C.lifeLevel(db).level) => H.heroSVG(level, (db.settings.avatar || {}).skin ?? 1, px, EYES);

function save() {
  try { C.saveTo(store, db); }
  catch (e) { toast('Could not save! Export a backup now.', null, true); }
}
// Run a change; on error roll back. Optional undo in the toast.
function act(fn, msg, undo = false) {
  const snap = JSON.stringify(db);
  try {
    const r = fn();
    save(); render();
    if (msg) toast(msg, undo ? () => { db = JSON.parse(snap); save(); render(); closeSheet(); toast('Undone'); } : null);
    return r === undefined ? true : r;
  } catch (e) {
    db = JSON.parse(snap);
    toast(e.message || String(e), null, true);
    return false;
  }
}

let toastTimer;
function toast(text, undoFn, bad = false) {
  const t = $('#toast');
  t.className = 'toast show' + (bad ? ' bad' : '');
  t.innerHTML = `<span>${esc(text)}</span>${undoFn ? '<button id="undoBtn">Undo</button>' : ''}`;
  if (undoFn) $('#undoBtn').onclick = () => { t.className = 'toast'; undoFn(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = 'toast'), undoFn ? 5000 : bad ? 4000 : 2200);
}

// ------------------------------------------------------------ sheet
let sheetKey = null;
function openSheet(title, body, key = title) {
  const sh = $('#sheet');
  const keep = sheetKey === key && $('#scrim').classList.contains('open') ? sh.scrollTop : 0;
  sheetKey = key;
  sh.innerHTML = `<div class="grab"></div><h3>${title}<button class="iconbtn x" onclick="A.close()" aria-label="Close">✕</button></h3>${body}`;
  $('#scrim').classList.add('open');
  sh.scrollTop = keep;
  document.body.style.overflow = 'hidden';
}
function closeSheet() { $('#scrim').classList.remove('open'); sheetKey = null; document.body.style.overflow = ''; }

// ------------------------------------------------------------ banners
function banners(home) {
  let h = '';
  if (updateWorker) h += `<div class="banner info"><span class="grow">A new version of RPG Portal is ready.</span><button class="btn gold" onclick="A.update()">Reload</button></div>`;
  if (loadProblem) h += `<div class="banner ${loaded.source === 'legacy' && !storageProblem ? 'info' : 'bad'}"><span class="grow">${esc(loadProblem)}</span><button class="btn ghost" onclick="A.dismissProblem()">OK</button></div>`;
  if (home) {
    const has = db.logs.length || db.inventory.items.length;
    const last = db.settings.lastBackupAt ? Date.parse(db.settings.lastBackupAt) : null;
    const days = last ? Math.floor((Date.now() - last) / 864e5) : null;
    if (has && (last === null || days >= 7))
      h += `<div class="banner warn"><span class="grow">${last === null ? 'No backup yet. Your data lives only on this phone.' : `Last backup ${days} days ago.`}</span><button class="btn gold" onclick="A.exportBackup()">Back up</button></div>`;
  }
  return h;
}

// ------------------------------------------------------------ views
function skillCard(s) {
  const xp = C.skillXP(db, s.id), p = C.practiceLevel(xp);
  const proven = s.proven && s.ladder[s.proven.index] ? s.ladder[s.proven.index].label : s.goals.length ? `${s.goals.filter(g => g.done).length}/${s.goals.length} goals` : null;
  return `<div class="item" onclick="A.skill('${s.id}')"><div class="ico">${esc(s.icon)}</div><div class="grow">
    <div class="ttl">${esc(s.name)}</div>
    <div><span class="tag">Practice Lv ${p.level}</span>${proven ? `<span class="tag mint">Proven: ${esc(proven)}</span>` : ''}${C.isRusty(db, s) ? '<span class="tag pink">Rusty</span>' : ''}${s.archived ? '<span class="tag dim">Archived</span>' : ''}</div>
    <div class="bar"><i style="width:${p.pct}%"></i></div><div class="tiny muted">${n0(xp)} XP · next level at ${n0(p.next)}</div>
  </div><span class="chev">›</span></div>`;
}
function questRow(q, cls = '') {
  const p = C.questProgress(db, q);
  const st = q.status === 'Completed' ? '<span class="tag mint">Done</span>' : q.status === 'Abandoned' ? '<span class="tag dim">Abandoned</span>' : q.status === 'Planned' ? '<span class="tag dim">Planned</span>' : '';
  const due = q.deadline ? `<span class="tag ${q.status === 'Active' && Date.parse(q.deadline) < Date.now() ? 'red' : ''}">Due ${esc(q.deadline)}</span>` : '';
  return `<div class="item ${cls}" onclick="A.quest('${q.id}')"><div class="ico">${q.type === 'Main' ? '⚔️' : '🗺️'}</div><div class="grow">
    <div class="ttl">${esc(q.name)}</div><div><span class="tag ${q.type === 'Main' ? 'gold' : ''}">${q.type}</span>${q.required ? '<span class="tag pink">Required</span>' : ''}${st}${due}</div>
    <div class="bar gold"><i style="width:${p}%"></i></div><div class="tiny muted">${p}%</div></div><span class="chev">›</span></div>`;
}
function logRow(l) {
  const st = l.status === 'pending' ? '<span class="tag gold">Awaiting approval</span>' : l.status === 'rejected' ? '<span class="tag dim">Rejected</span>' : l.status === 'voided' ? '<span class="tag red">Removed</span>' : '';
  const xp = l.status === 'approved' ? `<span class="b" style="color:var(--gold)">+${l.xp}</span>` : `<span class="muted">${l.xp}</span>`;
  return `<div class="item" onclick="A.logDetail('${l.id}')"><div class="grow"><div class="ttl ellip">${esc(l.text)}</div>
    <div class="tiny muted">${day(l.date)} · ${esc(tierLabel(l.tier))}${l.skillIds.length ? ' · ' + l.skillIds.map(skillName).map(esc).join(', ') : ''}</div>${st}${l.corrections.length && l.status !== 'voided' ? '<span class="tag dim">Corrected</span>' : ''}</div>${xp}</div>`;
}


function todayPanel() {
  const btns = C.quickToday(db);
  const st = C.streak(db), wk = C.daysThisWeek(db), target = db.settings.weekTarget || 5;
  const date = new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  if (!(db.settings.quick || []).length) return (db.assessments || []).length ? `<div class="panel today"><div class="row"><b class="grow">⚡ Today</b><button class="btn ghost sm" onclick="A.quickEdit()">Set up one-tap buttons</button></div></div>` : '';
  return `<div class="panel today">
    <div class="row"><span class="tdate grow">Today · ${esc(date)}</span><span class="small b" style="color:var(--gold)">${st ? `🔥 ${st}-day streak` : 'Start a streak today'}</span></div>
    <div class="qgrid">${btns.map(b => `<button class="qbtn ${b.log ? 'done' : ''}" onclick="A.quick('${b.id}')" aria-pressed="${!!b.log}"><span class="qe">${b.log ? '✓' : esc(b.emoji)}</span><span class="ql">${esc(b.label)}</span></button>`).join('') || '<div class="small muted">No buttons for today.</div>'}</div>
    <div class="row small" style="margin-top:10px"><span class="grow muted">This week: <b style="color:var(--ink)">${wk}/${target}</b> days</span><button class="link" style="background:none;border:0;color:var(--blue);font-weight:800;cursor:pointer" onclick="A.quickEdit()">Edit buttons</button></div>
    <div class="bar gold"><i style="width:${Math.min(100, Math.round(wk / target * 100))}%"></i></div>
  </div>`;
}

function vHome() {
  const xp = C.characterXP(db), week = C.xpSince(db, Date.now() - 7 * 864e5), lv = C.lifeLevel(db);
  const pending = db.logs.filter(l => l.status === 'pending');
  const maxStat = Math.max(100, ...db.stats.map(s => C.statXP(db, s.id)));
  const active = db.quests.filter(q => q.status === 'Active').sort((a, b) => (a.type === 'Main' ? 0 : 1) - (b.type === 'Main' ? 0 : 1)).slice(0, 3);
  const skills = db.skills.filter(s => !s.archived);
  const recent = db.logs.filter(l => l.status !== 'voided').slice(0, 5);
  return `${banners(true)}
  <div class="panel hero" onclick="A.profile()" role="button" aria-label="Open your profile"><div class="avatar">${avatarSVG(56)}</div><div class="grow">
    <p class="name">${esc(db.settings.name || 'Adventurer')}</p>
    <div class="small b" style="color:var(--mint)">Level ${lv.level} · ${esc(C.levelTitle(lv.level))}</div>
    <div class="bar gold"><i style="width:${lv.pct}%"></i></div>
    <div class="tiny muted" style="margin-top:4px"><span class="xpsmall">${n0(lv.total - lv.floor)}/${n0(lv.perLevel)}</span> · ${n0(lv.toNext)} XP to Level ${lv.level + 1} · +${n0(week)} this week${pending.length ? ` · <span style="color:var(--gold)">${pending.length} awaiting approval</span>` : ''}</div>
  </div><span class="chev">›</span></div>
  ${todayPanel()}
  ${pending.length ? `<div class="sec"><h2>Awaiting approval</h2></div><div class="panel tight">${pending.slice(0, 5).map(l => `
    <div class="item"><div class="grow" onclick="A.logDetail('${l.id}')"><div class="ttl ellip">${esc(l.text)}</div><div class="tiny muted">${esc(tierLabel(l.tier))} · +${l.xp} XP</div></div>
    <button class="btn gold sm" onclick="A.approve('${l.id}')">Approve</button></div>`).join('')}</div>` : ''}
  ${!(db.assessments || []).length ? `<div class="panel" style="border-color:var(--gold2)"><div class="b" style="font-size:17px">🎙 Set up your character</div>
    <ol class="small" style="margin:8px 0 0;padding-left:20px;line-height:1.6"><li>Copy the interviewer prompt.</li><li>Paste it into the Claude app and talk in voice mode, one short round at a time.</li><li>When a round ends, type <b>CODE</b>, copy the code, and import it here.</li></ol>
    <div class="actions"><button class="btn gold" onclick="A.copyInterview()">Copy prompt</button><button class="btn ghost" onclick="A.importAssessment()">Import code</button></div></div>` : ''}
  <div class="sec"><h2>Stats</h2><span class="tiny muted">XP · tap for details</span></div>
  <div class="grid stats">${db.stats.map(s => { const v = C.statXP(db, s.id); return `<button class="stat" onclick="A.stat('${s.id}')"><div class="si">${s.icon}</div><div class="n">${esc(s.name)}</div><div class="v">${n0(v)}</div><div class="bar"><i style="width:${Math.round((v / maxStat) * 100)}%"></i></div></button>`; }).join('')}</div>
  <div class="sec"><h2>Active quests</h2><button class="link" onclick="A.go('quests')">All →</button></div>
  <div class="panel tight">${active.length ? active.map(q => questRow(q)).join('') : `<div class="empty" style="margin:10px 0">No active quests. <button class="link sec" style="all:unset;color:var(--blue);cursor:pointer;font-weight:800" onclick="A.newQuest()">Start one</button></div>`}</div>
  <div class="sec"><h2>Skills</h2><button class="link" onclick="A.go('skills')">All →</button></div>
  <div class="panel tight">${skills.length ? skills.slice(0, 4).map(skillCard).join('') : '<div class="empty" style="margin:10px 0">No skills yet.</div>'}</div>
  <div class="sec"><h2>Recent activity</h2><button class="link" onclick="A.go('activity')">History →</button></div>
  <div class="panel tight">${recent.length ? recent.map(logRow).join('') : '<div class="empty" style="margin:10px 0">Nothing logged yet. Tap the big <b>＋</b> below after you do something real.</div>'}</div>`;
}

function vSkills() {
  const list = db.skills.filter(s => ui.showArchived || !s.archived);
  const archived = db.skills.filter(s => s.archived).length;
  return `${banners()}<div class="sec" style="margin-top:4px"><h2>Skills</h2><button class="link" onclick="A.newSkill()">＋ Add skill</button></div>
  <div class="panel tight">${list.length ? list.map(skillCard).join('') : '<div class="empty" style="margin:10px 0">Add a skill you are actively developing.</div>'}</div>
  ${archived ? `<button class="btn ghost full" onclick="A.toggleArchived()">${ui.showArchived ? 'Hide' : 'Show'} archived (${archived})</button>` : ''}
  <p class="small muted">Practice level grows with XP. Proven level only changes when you record evidence. They're separate on purpose.</p>`;
}

function vQuests() {
  const f = ui.quests;
  const match = q => f === 'All' || (f === 'Done' ? ['Completed', 'Abandoned'].includes(q.status) : q.status === f);
  const roots = db.quests.filter(q => !q.parentId && match(q));
  const shown = new Set();
  const tree = (q, depth) => { shown.add(q.id); return questRow(q, depth ? 'child' : '') + (C.children(db, q.id).length ? `<div style="margin-left:${depth ? 18 : 0}px">${C.children(db, q.id).map(c => tree(c, depth + 1)).join('')}</div>` : ''); };
  let html = roots.map(q => tree(q, 0)).join('');
  const stray = db.quests.filter(q => q.parentId && match(q) && !shown.has(q.id));
  html += stray.map(q => questRow(q).replace('<div class="ttl">', `<div class="tiny muted">in ${esc(questOf(q.parentId)?.name || '?')}</div><div class="ttl">`)).join('');
  return `${banners()}<div class="sec" style="margin-top:4px"><h2>Quest journal</h2><button class="link" onclick="A.newQuest()">＋ New quest</button></div>
  <div class="tabsmall">${['Active', 'Planned', 'Done', 'All'].map(t => `<button class="${t === f ? 'on' : ''}" onclick="A.questFilter('${t}')">${t}</button>`).join('')}</div>
  <div class="panel tight">${html || `<div class="empty" style="margin:10px 0">No ${f === 'All' ? '' : f.toLowerCase() + ' '}quests.</div>`}</div>`;
}

function itemListHTML() {
  const f = ui.items, q = f.q.toLowerCase();
  let list = db.inventory.items.filter(i => (f.status === 'All' || (f.status === 'Gone' ? i.status !== 'Owned' : i.status === f.status)) && (!f.cat || i.category === f.cat) && (!q || (i.name + ' ' + i.category + ' ' + i.notes).toLowerCase().includes(q)));
  const by = { value: (a, b) => b.value * b.qty - a.value * a.qty, name: (a, b) => a.name.localeCompare(b.name), recent: () => 0 };
  list = f.sort === 'recent' ? list.slice().reverse() : list.slice().sort(by[f.sort]);
  if (!list.length) return `<div class="empty" style="margin:10px 0">${db.inventory.items.length ? 'Nothing matches.' : 'Track things you own and could sell.'}</div>`;
  return list.map(i => `<div class="item" onclick="A.item('${i.id}')"><div class="ico">🎒</div><div class="grow"><div class="ttl ellip">${esc(i.name)}${i.qty > 1 ? ` <span class="muted">×${i.qty}</span>` : ''}</div>
    <div>${i.category ? `<span class="tag">${esc(i.category)}</span>` : ''}${i.rarity ? `<span class="tag gold">${esc(i.rarity)}</span>` : ''}${i.status !== 'Owned' ? `<span class="tag dim">${esc(i.status)}</span>` : ''}</div></div>
    <div style="text-align:right">${i.status === 'Sold' ? money(i.soldFor) + '<div class="tiny muted">sold</div>' : money(i.value * i.qty)}</div></div>`).join('');
}
function vItems() {
  const cats = [...new Set(db.inventory.items.map(i => i.category).filter(Boolean))].sort();
  const owned = db.inventory.items.filter(i => i.status === 'Owned');
  const f = ui.items;
  return `${banners()}<div class="panel"><div class="grid">
    <div onclick="A.cash()" style="cursor:pointer"><div class="tiny muted b">CASH ✎</div>${money(db.inventory.cash)}</div>
    <div><div class="tiny muted b">ITEMS (${owned.reduce((a, i) => a + i.qty, 0)})</div>${money(C.itemValueTotal(db))}</div>
    <div style="grid-column:1/-1;border-top:1px solid #33425f;padding-top:8px"><div class="tiny muted b">TOTAL</div><span style="font-size:22px">${money(C.totalAssets(db))}</span></div>
  </div><div class="actions"><button class="btn gold" onclick="A.newItem()">＋ Item</button><button class="btn ghost" onclick="A.cash()">Cash</button><button class="btn ghost" onclick="A.history()">History</button></div></div>
  <input id="itemSearch" placeholder="Search items" value="${esc(f.q)}" style="margin-bottom:8px">
  <div class="filters">
    <select id="fStatus">${[['Owned', 'Owned'], ['Gone', 'Sold / gone'], ['All', 'All']].map(([v, l]) => `<option value="${v}" ${f.status === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select id="fCat"><option value="">All categories</option>${cats.map(c => `<option ${f.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <select id="fSort">${[['value', 'Value'], ['name', 'Name'], ['recent', 'Newest']].map(([v, l]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
  </div>
  <div class="panel tight" id="itemList">${itemListHTML()}</div>`;
}

function vActivity() {
  const f = ui.activity;
  const list = db.logs.filter(l => f === 'All' ? l.status !== 'voided' : f === 'Pending' ? l.status === 'pending' : l.status === 'voided' || l.status === 'rejected');
  return `${banners()}<div class="sec" style="margin-top:4px"><h2>Activity history</h2><button class="link" onclick="A.log()">＋ Log</button></div>
  <div class="tabsmall">${[['All', 'All'], ['Pending', 'Awaiting approval'], ['Removed', 'Removed / rejected']].map(([v, l]) => `<button class="${v === f ? 'on' : ''}" onclick="A.activityFilter('${v}')">${l}</button>`).join('')}</div>
  <div class="panel tight">${list.length ? list.map(logRow).join('') : '<div class="empty" style="margin:10px 0">Nothing here.</div>'}</div>`;
}

const VIEWS = { home: vHome, skills: vSkills, quests: vQuests, items: vItems, activity: vActivity };
function render() {
  $('#view').innerHTML = VIEWS[route]();
  document.querySelectorAll('nav.tabs [data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === route || (route === 'activity' && b.dataset.go === 'home')));
  if (route === 'items') {
    const upd = () => { $('#itemList').innerHTML = itemListHTML(); };
    $('#itemSearch').oninput = e => { ui.items.q = e.target.value; upd(); };
    $('#fStatus').onchange = e => { ui.items.status = e.target.value; upd(); };
    $('#fCat').onchange = e => { ui.items.cat = e.target.value; upd(); };
    $('#fSort').onchange = e => { ui.items.sort = e.target.value; upd(); };
  }
  // keep an open sheet in sync with data
  if (sheetKey && refreshers[sheetKey.split(':')[0]]) refreshers[sheetKey.split(':')[0]](sheetKey.split(':')[1]);
}
const refreshers = {};

// ------------------------------------------------------------ log activity
function logSheet(pre = {}) {
  const auto = db.settings.autoApproveRoutine;
  const skills = db.skills.filter(s => !s.archived);
  const quests = db.quests.filter(q => q.status === 'Active' || q.status === 'Planned' || q.id === pre.questId);
  const tier = pre.tier || 'routine';
  const local = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  openSheet('＋ Log real progress', `
    ${pre.header ? `<div class="banner info">${esc(pre.header)}</div>` : ''}
    <label class="l" for="lText">What did you do?</label>
    <textarea id="lText" rows="2" placeholder="e.g. 30 min language podcast, summarised it out loud">${esc(pre.text || '')}</textarea>
    <label class="l">How significant?</label>
    <div class="seg" id="lTier">${Object.entries(C.RULES.tiers).map(([k, t]) => `<button type="button" data-t="${k}" class="${k === tier ? 'on' : ''}"><b>${t.label}</b><span>+${t.xp}</span></button>`).join('')}</div>
    <div class="hint" id="lHint"></div>
    <div id="lNoteWrap"><label class="l" for="lNote">What was new or hard?</label><input id="lNote" placeholder="One line"></div>
    <div id="lEvWrap"><label class="l" for="lEv">Evidence</label><input id="lEv" placeholder="Link, result, certificate, what you can now show"></div>
    ${skills.length ? `<label class="l">Skills used</label><div class="chips" id="lSkills">${skills.map(s => `<button type="button" class="chip ${(pre.skillIds || []).includes(s.id) ? 'on' : ''}" data-id="${s.id}">${esc(s.icon)} ${esc(s.name)}</button>`).join('')}</div>` : ''}
    ${quests.length ? `<label class="l" for="lQuest">Quest (optional)</label><select id="lQuest"><option value="">None</option>${quests.map(q => `<option value="${q.id}" ${q.id === pre.questId ? 'selected' : ''}>${esc(q.name)}</option>`).join('')}</select>` : ''}
    <details><summary>More options</summary>
      <label class="l" for="lDate">When</label><input id="lDate" type="datetime-local" value="${local}">
      <div class="two"><div><label class="l" for="lXP">Custom XP</label><input id="lXP" type="number" inputmode="numeric" min="0" max="1000" placeholder="default"></div>
      <div><label class="l" for="lReason">Reason</label><input id="lReason" placeholder="Why different?"></div></div>
      <button type="button" class="btn ghost full" style="margin-top:12px" id="lClaude">✨ Ask Claude to judge the tier</button>
      <textarea id="lPrompt" hidden readonly style="margin-top:8px;min-height:140px"></textarea>
    </details>
    <div class="preview" id="lPreview"></div><div class="err" id="lErr"></div>
    <div class="actions" id="lActions"></div>`, 'log');

  const st = { tier };
  const draft = () => {
    const xpRaw = val('lXP').trim();
    return { text: val('lText'), tier: st.tier, note: val('lNote'), evidence: val('lEv'), skillIds: [...document.querySelectorAll('#lSkills .chip.on')].map(b => b.dataset.id),
      questId: val('lQuest') || null, date: val('lDate') ? new Date(val('lDate')).toISOString() : undefined, xp: xpRaw === '' ? null : Number(xpRaw), reason: val('lReason'), kind: pre.kind };
  };
  const refresh = () => {
    const t = C.RULES.tiers[st.tier], d = draft(), xp = d.xp ?? t.xp, isAuto = st.tier === 'routine' && auto && d.xp == null;
    document.querySelectorAll('#lTier button').forEach(b => b.classList.toggle('on', b.dataset.t === st.tier));
    $('#lHint').textContent = t.hint;
    $('#lNoteWrap').hidden = st.tier === 'routine';
    $('#lNote').placeholder = st.tier === 'notable' ? 'Required: one line' : 'Optional';
    $('#lEvWrap').hidden = C.RULES.tiers[st.tier].needs !== 'evidence';
    $('#lPreview').innerHTML = `<span class="xp">+${n0(xp)} XP</span> · ${isAuto ? 'added automatically' : 'you approve it'} · rules v${C.RULES.version}`;
    $('#lActions').innerHTML = isAuto ? `<button class="btn gold full" id="lGo">Log it</button>`
      : `<button class="btn ghost" id="lLater">Save for later</button><button class="btn gold" id="lGo">Approve +${n0(xp)} XP</button>`;
    $('#lGo').onclick = () => submit(true);
    if ($('#lLater')) $('#lLater').onclick = () => submit(false);
  };
  const submit = approveNow => {
    const d = draft();
    const errs = C.checkLog(d);
    if (errs.length) { $('#lErr').textContent = errs[0]; return; }
    const dup = C.findDuplicate(db, d, d.date ? Date.parse(d.date) : Date.now());
    if (dup && !confirm(`You already logged "${dup.text}" (${day(dup.date)}). Log it again?`)) return;
    const l = act(() => C.addLog(db, d, { approveNow }));
    if (!l) return;
    closeSheet();
    toast(l.status === 'approved' ? `+${l.xp} XP` : 'Saved. Approve it when you are ready.', () => { db.logs = db.logs.filter(x => x.id !== l.id); save(); render(); toast('Undone'); });
  };
  document.querySelectorAll('#lTier button').forEach(b => (b.onclick = () => { st.tier = b.dataset.t; refresh(); }));
  document.querySelectorAll('#lSkills .chip').forEach(b => (b.onclick = () => b.classList.toggle('on')));
  $('#lXP').oninput = refresh;
  $('#lClaude').onclick = async () => {
    const p = C.claudePrompt(db, draft());
    try { await navigator.clipboard.writeText(p); toast('Prompt copied. Paste it into Claude.'); }
    catch { const ta = $('#lPrompt'); ta.hidden = false; ta.value = p; ta.select(); toast('Copy the prompt below into Claude.'); }
  };
  refresh();
  if (!pre.text) setTimeout(() => $('#lText')?.focus(), 250);
}

function logDetail(id) {
  const l = db.logs.find(x => x.id === id); if (!l) return closeSheet();
  const q = l.questId && questOf(l.questId);
  openSheet('📜 Activity', `
    <p class="b" style="font-size:18px;margin:0 0 8px">${esc(l.text)}</p>
    <dl class="kv"><dt>When</dt><dd>${new Date(l.date).toLocaleString()}</dd>
    <dt>Tier</dt><dd>${esc(tierLabel(l.tier))}</dd><dt>XP</dt><dd><b style="color:var(--gold)">${l.xp}</b> · ${esc(l.status)}</dd>
    <dt>Why</dt><dd>${esc(l.reason)}</dd><dt>Rules</dt><dd>${l.rulesVersion ? 'v' + l.rulesVersion : 'V0.3 formula (legacy)'}</dd>
    ${l.skillIds.length ? `<dt>Skills</dt><dd>${l.skillIds.map(skillName).map(esc).join(', ')}</dd>` : ''}
    ${q ? `<dt>Quest</dt><dd>${esc(q.name)}</dd>` : ''}
    ${l.note ? `<dt>New/hard</dt><dd>${esc(l.note)}</dd>` : ''}${l.evidence ? `<dt>Evidence</dt><dd>${esc(l.evidence)}</dd>` : ''}</dl>
    ${l.corrections.length ? `<h4>History</h4>${l.corrections.map(c => `<div class="small" style="padding:6px 0;border-bottom:1px solid #33425f">${day(c.date)}: ${c.change ? esc(c.change) : `XP ${c.before.xp} → ${c.after.xp ?? c.before.xp}${c.after.tier ? `, tier ${esc(tierLabel(c.after.tier))}` : ''}`} · <span class="muted">${esc(c.reason)}</span></div>`).join('')}` : ''}
    <div class="actions">${l.status === 'pending' ? `<button class="btn ghost" onclick="A.reject('${l.id}')">Reject</button><button class="btn gold" onclick="A.approve('${l.id}')">Approve +${l.xp}</button>` : ''}
    ${l.status === 'approved' ? `<button class="btn ghost" onclick="A.correct('${l.id}')">Correct</button>` : ''}
    ${l.status !== 'voided' ? `<button class="btn danger" onclick="A.voidLog('${l.id}')">Remove</button>` : ''}</div>`, 'logd:' + id);
}
refreshers.logd = logDetail;

function correctSheet(id) {
  const l = db.logs.find(x => x.id === id);
  const skills = db.skills.filter(s => !s.archived || l.skillIds.includes(s.id));
  openSheet('✎ Correct activity', `<p class="small muted">The original stays in the history.</p>
    <label class="l">Tier</label><select id="cTier">${Object.entries(C.RULES.tiers).map(([k, t]) => `<option value="${k}" ${k === l.tier ? 'selected' : ''}>${t.label} (+${t.xp})</option>`).join('')}</select>
    <label class="l" for="cXP">XP</label><input id="cXP" type="number" inputmode="numeric" min="0" max="1000" value="${l.xp}">
    <label class="l">Skills</label><div class="chips" id="cSkills">${skills.map(s => `<button type="button" class="chip ${l.skillIds.includes(s.id) ? 'on' : ''}" data-id="${s.id}">${esc(s.icon)} ${esc(s.name)}</button>`).join('')}</div>
    <label class="l" for="cReason">Reason for the correction</label><input id="cReason" placeholder="Required">
    <div class="actions"><button class="btn ghost" onclick="A.logDetail('${id}')">Back</button><button class="btn gold" id="cSave">Save correction</button></div>`, 'corr');
  document.querySelectorAll('#cSkills .chip').forEach(b => (b.onclick = () => b.classList.toggle('on')));
  $('#cTier').onchange = e => { $('#cXP').value = C.RULES.tiers[e.target.value].xp; };
  $('#cSave').onclick = () => {
    const xp = Number(val('cXP'));
    if (!(xp >= 0 && xp <= 1000)) return toast('XP must be 0–1000', null, true);
    const ch = { tier: val('cTier'), xp, skillIds: [...document.querySelectorAll('#cSkills .chip.on')].map(b => b.dataset.id) };
    if (act(() => C.correctLog(db, id, ch, val('cReason')), 'Corrected', true)) logDetail(id);
  };
}

// ------------------------------------------------------------ skills
function skillSheet(id) {
  const s = db.skills.find(x => x.id === id); if (!s) return closeSheet();
  const xp = C.skillXP(db, s.id), p = C.practiceLevel(xp);
  const lvl = s.proven && s.ladder[s.proven.index];
  const w = Object.entries(s.weights).filter(([, v]) => v > 0).map(([k, v]) => `${db.stats.find(x => x.id === k)?.name || k} ${v}%`).join(' · ');
  const logs = db.logs.filter(l => l.skillIds.includes(s.id) && l.status !== 'voided').slice(0, 5);
  openSheet(`${esc(s.icon)} ${esc(s.name)}`, `
    ${C.isRusty(db, s) ? `<div class="banner warn">Rusty: no activity in ${db.settings.rustyDays}+ days. XP is kept.</div>` : ''}
    <h4>Practice (from XP)</h4>
    <div class="row"><b>Level ${p.level}</b><span class="grow"></span><span class="small muted">${n0(xp)} / ${n0(p.next)} XP</span></div><div class="bar"><i style="width:${p.pct}%"></i></div>
    <h4>Proven level (needs evidence)</h4>
    ${s.ladder.length ? `${lvl ? `<div class="b" style="font-size:18px">${esc(lvl.label)}</div><div class="small">${esc(lvl.desc)}</div><div class="hint">Evidence: ${esc(s.proven.evidence)} · ${day(s.proven.date)}</div>` : '<div class="muted small">Not set yet.</div>'}
      <button class="btn ghost sm" style="margin-top:8px" onclick="A.proven('${s.id}')">Update proven level</button>`
      : '<div class="small muted">This skill has no level ladder. Its proven progress is the goals below. You can add levels with Edit.</div>'}
    <h4>Goals</h4>
    ${s.goals.length ? s.goals.map(g => `<div class="check"><input type="checkbox" ${g.done ? 'checked' : ''} onchange="A.goal('${s.id}','${g.id}',this.checked)" aria-label="Done">
      <div class="grow"><div class="${g.done ? 'done' : ''}">${esc(g.text)}</div>${g.done && g.evidence ? `<div class="hint">✓ ${esc(g.evidence)} · ${day(g.date)}</div>` : ''}</div>
      <button class="btn ghost sm" onclick="A.delGoal('${s.id}','${g.id}')" aria-label="Delete goal">✕</button></div>`).join('') : '<div class="small muted">No goals yet.</div>'}
    <div class="row" style="margin-top:8px"><input id="newGoal" placeholder="Add a goal you could prove"><button class="btn ghost sm" onclick="A.addGoal('${s.id}')">Add</button></div>
    <h4>Feeds stats</h4><div class="row"><span class="grow small">${esc(w)}</span><button class="btn ghost sm" onclick="A.weights('${s.id}')">Edit</button></div>
    <h4>Recent activity</h4>${logs.length ? `<div>${logs.map(logRow).join('')}</div>` : '<div class="small muted">None yet.</div>'}
    <div class="actions"><button class="btn ghost" onclick="A.editSkill('${s.id}')">Edit</button><button class="btn ghost" onclick="A.archive('${s.id}')">${s.archived ? 'Unarchive' : 'Archive'}</button><button class="btn gold" onclick="A.log({skillIds:['${s.id}']})">＋ Log</button></div>`, 'skill:' + id);
}
refreshers.skill = skillSheet;

const parseLadder = txt => txt.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [label, ...rest] = l.split(/\s+[—–-]\s+/); return { label: label.trim(), desc: rest.join(' - ').trim() }; });
function skillForm(id) {
  const s = id ? db.skills.find(x => x.id === id) : null;
  const statOpts = sel => db.stats.map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${x.icon} ${esc(x.name)}</option>`).join('');
  openSheet(s ? '✎ Edit skill' : '🌳 New skill', `
    <div class="two" style="grid-template-columns:1fr 90px"><div><label class="l" for="sName">Name</label><input id="sName" value="${esc(s?.name || '')}" placeholder="Python, Drawing, Cooking"></div>
    <div><label class="l" for="sIcon">Icon</label><input id="sIcon" value="${esc(s?.icon || '⭐')}" maxlength="4" style="text-align:center"></div></div>
    ${s ? '' : `<label class="l">Main stat</label><div class="two"><select id="sStat1">${statOpts('mind')}</select><select id="sStat2"><option value="">No second stat</option>${statOpts('')}</select></div><div class="hint">With two stats: 60% / 40%. You can fine-tune later.</div>`}
    <label class="l">Level ladder</label>
    <select id="sPreset"><option value="none">None (use goals only)</option><option value="cefr">Language: CEFR A1–C2</option><option value="custom" ${s?.ladder.length ? 'selected' : ''}>Custom levels</option></select>
    <textarea id="sLadder" ${s?.ladder.length ? '' : 'hidden'} placeholder="One level per line: Label - description">${esc((s?.ladder || []).map(l => `${l.label}${l.desc ? ' - ' + l.desc : ''}`).join('\n'))}</textarea>
    ${s ? '' : `<label class="l" for="sGoals">Goals you could prove (one per line, optional)</label><textarea id="sGoals" placeholder="Build a small app that reads a file"></textarea>`}
    <div class="err" id="sErr"></div>
    <div class="actions">${s ? `<button class="btn ghost" onclick="A.skill('${s.id}')">Back</button>` : ''}<button class="btn gold" id="sSave">Save</button></div>`, 'skillform');
  $('#sPreset').onchange = e => {
    const ta = $('#sLadder');
    if (e.target.value === 'cefr') { ta.hidden = false; ta.value = C.CEFR.map(l => `${l.label} - ${l.desc}`).join('\n'); }
    else ta.hidden = e.target.value === 'none';
  };
  $('#sSave').onclick = () => {
    const name = val('sName').trim(); if (!name) return ($('#sErr').textContent = 'Give the skill a name.');
    if (!s && db.skills.some(x => x.name.toLowerCase() === name.toLowerCase())) return ($('#sErr').textContent = 'You already have that skill.');
    const ladder = val('sPreset') === 'none' ? [] : parseLadder(val('sLadder'));
    if (s) {
      act(() => {
        Object.assign(s, { name, icon: val('sIcon') || '⭐', ladder });
        if (s.proven && !ladder[s.proven.index]) s.proven = null;
      }, 'Saved');
      skillSheet(s.id);
    } else {
      const a = val('sStat1'), b = val('sStat2');
      const weights = b && b !== a ? { [a]: 60, [b]: 40 } : { [a]: 100 };
      const ns = { id: C.uid(), name, icon: val('sIcon') || '⭐', createdAt: C.nowISO(), archived: false, weights, ladder, proven: null, provenHistory: [],
        goals: val('sGoals').split('\n').map(t => t.trim()).filter(Boolean).map(text => ({ id: C.uid(), text, done: false })) };
      act(() => db.skills.push(ns), 'Skill added');
      skillSheet(ns.id);
    }
  };
  setTimeout(() => $('#sName')?.focus(), 250);
}

function provenSheet(id) {
  const s = db.skills.find(x => x.id === id);
  openSheet('🏅 Proven level', `<p class="small muted">Set this only when you can point to evidence: an exam, a certificate, a finished project, someone qualified who assessed you.</p>
    <label class="l" for="pIdx">Level</label><select id="pIdx"><option value="">Not set</option>${s.ladder.map((l, i) => `<option value="${i}" ${s.proven?.index === i ? 'selected' : ''}>${esc(l.label)}</option>`).join('')}</select>
    <div class="hint" id="pDesc"></div>
    <label class="l" for="pEv">Evidence</label><textarea id="pEv" placeholder="e.g. B2 exam certificate, June 2027"></textarea>
    ${s.provenHistory?.length ? `<h4>History</h4>${s.provenHistory.slice().reverse().map(h => `<div class="small" style="padding:4px 0">${day(h.date)}: ${h.index == null ? 'cleared' : esc(s.ladder[h.index]?.label || '?')} <span class="muted">${esc(h.evidence || h.note || '')}</span></div>`).join('')}` : ''}
    <div class="actions"><button class="btn ghost" onclick="A.skill('${id}')">Back</button><button class="btn gold" id="pSave">Save</button></div>`, 'proven');
  const desc = () => { const i = val('pIdx'); $('#pDesc').textContent = i === '' ? '' : s.ladder[i].desc; };
  $('#pIdx').onchange = desc; desc();
  $('#pSave').onclick = () => { const i = val('pIdx'); if (act(() => C.setProven(db, id, i === '' ? null : Number(i), val('pEv')), 'Proven level updated', true)) skillSheet(id); };
}

function weightsSheet(id) {
  const s = db.skills.find(x => x.id === id);
  openSheet('⚖️ Stat links', `<p class="small muted">How much of ${esc(s.name)}'s XP flows into each stat. Must add up to 100.</p>
    ${db.stats.map(st => `<div class="row" style="margin-top:8px"><span class="grow">${st.icon} ${esc(st.name)}</span><input class="wIn" data-id="${st.id}" type="number" inputmode="numeric" min="0" max="100" value="${s.weights[st.id] || 0}" style="width:90px"></div>`).join('')}
    <div class="preview">Total: <span id="wSum"></span>%</div>
    <div class="actions"><button class="btn ghost" onclick="A.skill('${id}')">Back</button><button class="btn gold" id="wSave">Save</button></div>`, 'weights');
  const read = () => Object.fromEntries([...document.querySelectorAll('.wIn')].map(i => [i.dataset.id, Number(i.value) || 0]).filter(([, v]) => v));
  const sum = () => { const t = Object.values(read()).reduce((a, b) => a + b, 0); $('#wSum').textContent = t; $('#wSum').style.color = t === 100 ? 'var(--mint)' : 'var(--red)'; };
  document.querySelectorAll('.wIn').forEach(i => (i.oninput = sum)); sum();
  $('#wSave').onclick = () => { const w = read(); if (!C.weightsValid(w)) return toast('Weights must add up to 100', null, true); act(() => { s.weights = w; }, 'Saved'); skillSheet(id); };
}

function goalEvidenceSheet(sid, gid) {
  const s = db.skills.find(x => x.id === sid), g = s.goals.find(x => x.id === gid);
  openSheet('✓ Goal reached', `<p class="b">${esc(g.text)}</p><label class="l" for="gEv">How do you know? (evidence)</label><textarea id="gEv" placeholder="What you did or can show"></textarea>
    <label class="check" style="border:0"><input type="checkbox" id="gLog" checked><span>Also log it as a Milestone (+${C.RULES.tiers.milestone.xp} XP, you approve)</span></label>
    <div class="actions"><button class="btn ghost" onclick="A.skill('${sid}')">Cancel</button><button class="btn gold" id="gSave">Save</button></div>`, 'goal');
  $('#gSave').onclick = () => {
    const ev = val('gEv').trim(); if (!ev) return toast('Add evidence first', null, true);
    const withLog = $('#gLog').checked;
    act(() => {
      Object.assign(g, { done: true, evidence: ev, date: C.nowISO() });
      if (withLog) C.addLog(db, { text: `Goal reached: ${g.text}`, tier: 'milestone', evidence: ev, skillIds: [sid], kind: 'goal' });
    }, withLog ? 'Goal done. Milestone awaits approval.' : 'Goal done', true);
    skillSheet(sid);
  };
}

function statSheet(id) {
  const st = db.stats.find(x => x.id === id);
  const contrib = db.skills.filter(s => !s.archived && s.weights[id]).map(s => ({ s, v: Math.round(C.skillXP(db, s.id) * s.weights[id] / 100) })).sort((a, b) => b.v - a.v);
  openSheet(`${st.icon} ${esc(st.name)}`, `<div class="xpbig">${n0(C.statXP(db, id))} XP</div>
    <h4>Baseline note</h4><textarea id="stNote">${esc(st.note)}</textarea>
    <div class="small muted" style="margin-top:4px">Confidence: ${esc(st.confidence)}. A starting impression, not a measurement.${st.evidence ? `<br>Based on: ${esc(st.evidence)}` : ''}</div>
    ${(st.history || []).length ? `<details><summary>Earlier notes (${st.history.length})</summary>${st.history.slice().reverse().map(h => `<div class="small" style="padding:5px 0;border-bottom:1px solid #33425f">${day(h.date)} · <span class="muted">${esc(h.confidence)}</span><br>${esc(h.note)}</div>`).join('')}</details>` : ''}
    <p class="small muted">Covers: ${esc(C.STAT_DEFS.find(d => d.id === id)?.covers || '')}</p>
    <h4>Fed by</h4>${contrib.length ? contrib.map(c => `<div class="row small" style="padding:5px 0"><span class="grow">${esc(c.s.icon)} ${esc(c.s.name)} (${c.s.weights[id]}%)</span><b>${n0(c.v)} XP</b></div>`).join('') : '<div class="small muted">No skills feed this stat yet. Link one from a skill\'s "Feeds stats".</div>'}
    <div class="actions"><button class="btn gold" id="stSave">Save note</button></div>`, 'stat:' + id);
  $('#stSave').onclick = () => { act(() => { st.note = val('stNote'); }, 'Saved'); };
}

// ------------------------------------------------------------ quests
function questSheet(id) {
  const q = questOf(id); if (!q) return closeSheet();
  const kids = C.children(db, id), p = C.questProgress(db, q), parent = q.parentId && questOf(q.parentId);
  const open = !['Completed', 'Abandoned'].includes(q.status);
  const xp = db.logs.filter(l => l.questId === id && l.status === 'approved').reduce((a, l) => a + l.xp, 0);
  openSheet(`${q.type === 'Main' ? '⚔️' : '🗺️'} ${esc(q.name)}`, `
    <div><span class="tag ${q.type === 'Main' ? 'gold' : ''}">${q.type} quest</span><span class="tag">${esc(q.status)}</span>${q.deadline ? `<span class="tag">Due ${esc(q.deadline)}</span>` : ''}${q.required ? '<span class="tag pink">Required</span>' : ''}${xp ? `<span class="tag gold">${n0(xp)} XP earned</span>` : ''}</div>
    ${parent ? `<div class="small muted" style="margin-top:6px">Part of <a href="#" onclick="A.quest('${parent.id}');return false" style="color:var(--blue)">${esc(parent.name)}</a></div>` : ''}
    ${q.description ? `<p class="small">${esc(q.description)}</p>` : ''}
    <div class="row" style="margin-top:10px"><b>${p}%</b><div class="grow bar gold" style="margin:0"><i style="width:${p}%"></i></div></div>
    ${!q.objectives.length && !kids.length && open ? `<label class="l" for="qManual">Progress (no objectives, so set it by hand)</label><input id="qManual" type="range" min="0" max="100" step="5" value="${q.manualProgress || 0}">` : ''}
    <h4>Objectives</h4>
    ${q.objectives.map(o => `<div class="check"><input type="checkbox" ${o.done ? 'checked' : ''} ${open ? '' : 'disabled'} onchange="A.obj('${id}','${o.id}',this.checked)" aria-label="Done"><div class="grow ${o.done ? 'done' : ''}">${esc(o.text)}</div>${open ? `<button class="btn ghost sm" onclick="A.delObj('${id}','${o.id}')" aria-label="Delete">✕</button>` : ''}</div>`).join('') || '<div class="small muted">None.</div>'}
    ${open ? `<div class="row" style="margin-top:8px"><input id="newObj" placeholder="Add an objective"><button class="btn ghost sm" onclick="A.addObj('${id}')">Add</button></div>` : ''}
    <h4>Sub-quests</h4>
    ${kids.length ? kids.map(k => questRow(k)).join('') : '<div class="small muted">None.</div>'}
    ${open ? `<button class="btn ghost sm" style="margin-top:8px" onclick="A.newQuest('${id}')">＋ Sub-quest</button>` : ''}
    <div class="actions">${open ? `<button class="btn gold" onclick="A.completeQuest('${id}')">Complete</button><button class="btn ghost" onclick="A.log({questId:'${id}'})">＋ Log</button>` : `<button class="btn ghost" onclick="A.reopen('${id}')">Reopen</button>`}</div>
    <div class="actions"><button class="btn ghost" onclick="A.editQuest('${id}')">Edit</button>${open ? `<button class="btn ghost" onclick="A.abandon('${id}')">Abandon</button>` : ''}<button class="btn danger" onclick="A.delQuest('${id}')">Delete</button></div>`, 'quest:' + id);
  const r = $('#qManual');
  if (r) r.onchange = () => act(() => { q.manualProgress = Number(r.value); });
}
refreshers.quest = questSheet;

function questForm(id, parentId) {
  const q = id ? questOf(id) : null;
  const par = q ? q.parentId : parentId || '';
  const parents = db.quests.filter(x => !q || C.canParent(db, q.id, x.id));
  openSheet(q ? '✎ Edit quest' : parentId ? '🎯 New sub-quest' : '🎯 New quest', `
    <label class="l" for="qName">Name</label><input id="qName" value="${esc(q?.name || '')}" placeholder="e.g. Pass the B2 exam">
    <div class="two"><div><label class="l" for="qType">Type</label><select id="qType">${['Main', 'Side'].map(t => `<option ${(q?.type || 'Main') === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label class="l" for="qStatus">Status</label><select id="qStatus">${['Planned', 'Active', 'Completed', 'Abandoned'].map(t => `<option ${(q?.status || 'Active') === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
    <label class="l" for="qDesc">What does done look like?</label><textarea id="qDesc">${esc(q?.description || '')}</textarea>
    <div class="two"><div><label class="l" for="qDeadline">Deadline (optional)</label><input id="qDeadline" type="date" value="${esc(q?.deadline || '')}"></div>
    <div><label class="l" for="qParent">Part of</label><select id="qParent"><option value="">Nothing (top level)</option>${parents.map(x => `<option value="${x.id}" ${x.id === par ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div></div>
    <label class="check" style="border:0"><input type="checkbox" id="qReq" ${q?.required || (!q && parentId) ? 'checked' : ''}><span>Required before the parent quest can be completed</span></label>
    ${q ? '' : `<label class="l" for="qObjs">Objectives (one per line, optional)</label><textarea id="qObjs" placeholder="Book the exam&#10;Do 3 mock tests"></textarea>`}
    <div class="err" id="qErr"></div>
    <div class="actions">${q ? `<button class="btn ghost" onclick="A.quest('${q.id}')">Back</button>` : ''}<button class="btn gold" id="qSave">Save</button></div>`, 'questform');
  $('#qSave').onclick = () => {
    const name = val('qName').trim(); if (!name) return ($('#qErr').textContent = 'Give the quest a name.');
    const fields = { name, type: val('qType'), status: val('qStatus'), description: val('qDesc'), deadline: val('qDeadline'), parentId: val('qParent') || null, required: $('#qReq').checked && !!val('qParent') };
    if (fields.status === 'Completed') {
      const tmp = q || { id: '_new' };
      const b = q ? C.blockers(db, tmp) : [];
      if (b.length) return ($('#qErr').textContent = 'Finish required sub-quests first: ' + b.map(x => x.name).join(', '));
    }
    if (q) {
      act(() => { if (fields.status === 'Completed' && q.status !== 'Completed') q.completedAt = C.nowISO(); Object.assign(q, fields); }, 'Saved');
      questSheet(q.id);
    } else {
      const nq = { id: C.uid(), ...fields, manualProgress: 0, createdAt: C.nowISO(), completedAt: fields.status === 'Completed' ? C.nowISO() : null,
        objectives: val('qObjs').split('\n').map(t => t.trim()).filter(Boolean).map(text => ({ id: C.uid(), text, done: false })) };
      act(() => db.quests.push(nq), 'Quest added');
      questSheet(nq.id);
    }
  };
  setTimeout(() => $('#qName')?.focus(), 250);
}

// ------------------------------------------------------------ inventory
function itemSheet(id) {
  const i = db.inventory.items.find(x => x.id === id); if (!i) return closeSheet();
  const owned = i.status === 'Owned';
  openSheet(`🎒 ${esc(i.name)}`, `
    <dl class="kv">
      <dt>Value</dt><dd>${money(i.value)} each${i.qty > 1 ? ` · ${money(i.value * i.qty)} total` : ''}</dd>
      <dt>Quantity</dt><dd>${i.qty}</dd><dt>Status</dt><dd>${esc(i.status)}${i.soldFor != null ? ` for ${money(i.soldFor)} · ${day(i.soldAt)}` : ''}</dd>
      ${i.category ? `<dt>Category</dt><dd>${esc(i.category)}</dd>` : ''}${i.purchase ? `<dt>Paid</dt><dd>${money(i.purchase)}</dd>` : ''}
      ${i.acquired ? `<dt>Acquired</dt><dd>${esc(i.acquired)}</dd>` : ''}${i.condition !== '' ? `<dt>Condition</dt><dd>${esc(i.condition)}/10</dd>` : ''}
      ${i.rarity ? `<dt>Rarity</dt><dd>${esc(i.rarity)} <span class="muted small">(cosmetic)</span></dd>` : ''}${i.notes ? `<dt>Notes</dt><dd>${esc(i.notes)}</dd>` : ''}
    </dl>
    ${owned ? `<div class="actions"><button class="btn gold" onclick="A.sell('${id}')">Sell</button><button class="btn ghost" onclick="A.dispose('${id}')">Lost / gave away</button></div>` : ''}
    <div class="actions"><button class="btn ghost" onclick="A.editItem('${id}')">Edit</button><button class="btn danger" onclick="A.delItem('${id}')">Delete</button></div>
    <p class="hint">Delete is for mistakes. For real events use Sell or Lost so the history stays right.</p>`, 'item:' + id);
}
refreshers.item = itemSheet;

function itemForm(id) {
  const i = id ? db.inventory.items.find(x => x.id === id) : null;
  const cats = [...new Set(db.inventory.items.map(x => x.category).filter(Boolean))];
  openSheet(i ? '✎ Edit item' : '🎒 New item', `
    <label class="l" for="iName">Name</label><input id="iName" value="${esc(i?.name || '')}" placeholder="iPhone 13, bike, camera">
    <div class="two"><div><label class="l" for="iVal">Resale value each (${esc(db.settings.currency)})</label><input id="iVal" type="number" inputmode="decimal" min="0" value="${i ? i.value : ''}" placeholder="What it would sell for"></div>
    <div><label class="l" for="iQty">Quantity</label><input id="iQty" type="number" inputmode="numeric" min="1" value="${i?.qty || 1}" ${i && i.status !== 'Owned' ? 'disabled' : ''}></div></div>
    <div class="two"><div><label class="l" for="iCat">Category</label><input id="iCat" list="catList" value="${esc(i?.category || '')}" placeholder="Electronics"><datalist id="catList">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
    <div><label class="l" for="iPaid">Paid (optional)</label><input id="iPaid" type="number" inputmode="decimal" min="0" value="${i?.purchase || ''}"></div></div>
    <div class="two"><div><label class="l" for="iAcq">Acquired (optional)</label><input id="iAcq" value="${esc(i?.acquired || '')}" placeholder="2024"></div>
    <div><label class="l" for="iCond">Condition 1–10</label><input id="iCond" type="number" inputmode="numeric" min="1" max="10" value="${esc(i?.condition ?? '')}"></div></div>
    <label class="l" for="iRar">Rarity (just for fun, no effect on value)</label><select id="iRar">${['', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'].map(r => `<option value="${r}" ${(i?.rarity || '') === r ? 'selected' : ''}>${r || 'None'}</option>`).join('')}</select>
    <label class="l" for="iNotes">Notes</label><textarea id="iNotes">${esc(i?.notes || '')}</textarea>
    <div class="err" id="iErr"></div>
    <div class="actions">${i ? `<button class="btn ghost" onclick="A.item('${i.id}')">Back</button>` : ''}<button class="btn gold" id="iSave">Save</button></div>`, 'itemform');
  $('#iSave').onclick = () => {
    const name = val('iName').trim(), value = Number(val('iVal') || 0), qty = Math.floor(Number(val('iQty') || 1));
    if (!name) return ($('#iErr').textContent = 'Give the item a name.');
    if (!(value >= 0)) return ($('#iErr').textContent = 'Value must be 0 or more.');
    if (!(qty >= 1)) return ($('#iErr').textContent = 'Quantity must be at least 1.');
    const cond = val('iCond') === '' ? '' : Math.max(1, Math.min(10, Number(val('iCond'))));
    const rest = { name, category: val('iCat').trim(), purchase: Number(val('iPaid') || 0), acquired: val('iAcq').trim(), condition: cond, rarity: val('iRar'), notes: val('iNotes') };
    if (i) {
      act(() => { if (value !== i.value) C.revalueItem(db, i.id, value); if (i.status === 'Owned') i.qty = qty; Object.assign(i, rest); }, 'Saved');
      itemSheet(i.id);
    } else {
      const it = act(() => C.addItem(db, { ...rest, value, qty }), 'Item added', true);
      if (it) closeSheet();
    }
  };
  setTimeout(() => $('#iName')?.focus(), 250);
}

function sellSheet(id) {
  const i = db.inventory.items.find(x => x.id === id);
  openSheet(`💰 Sell ${esc(i.name)}`, `
    <div class="two"><div><label class="l" for="sQty">How many</label><input id="sQty" type="number" inputmode="numeric" min="1" max="${i.qty}" value="${i.qty}"></div>
    <div><label class="l" for="sAmt">Total received (${esc(db.settings.currency)})</label><input id="sAmt" type="number" inputmode="decimal" min="0" value="${i.value * i.qty}"></div></div>
    <div class="preview" id="sPrev"></div>
    <div class="actions"><button class="btn ghost" onclick="A.item('${id}')">Back</button><button class="btn gold" id="sGo">Confirm sale</button></div>`, 'sell');
  const prev = () => { const a = Number(val('sAmt')) || 0; $('#sPrev').innerHTML = `Cash: ${money(db.inventory.cash)} → ${money(Number(db.inventory.cash) + a)}`; };
  $('#sAmt').oninput = prev;
  $('#sQty').oninput = () => { $('#sAmt').value = i.value * (Number(val('sQty')) || 0); prev(); };
  prev();
  $('#sGo').onclick = () => { if (act(() => C.sellItem(db, id, val('sQty'), val('sAmt')), 'Sold. Cash updated.', true)) closeSheet(); };
}
function disposeSheet(id) {
  const i = db.inventory.items.find(x => x.id === id);
  openSheet(`${esc(i.name)}: gone`, `<label class="l" for="dSt">What happened</label><select id="dSt"><option>Lost</option><option>Given Away</option></select>
    <label class="l" for="dQty">How many</label><input id="dQty" type="number" inputmode="numeric" min="1" max="${i.qty}" value="${i.qty}">
    <div class="actions"><button class="btn ghost" onclick="A.item('${id}')">Back</button><button class="btn gold" id="dGo">Confirm</button></div>`, 'dispose');
  $('#dGo').onclick = () => { if (act(() => C.disposeItem(db, id, val('dSt'), val('dQty')), 'Recorded', true)) closeSheet(); };
}
function cashSheet() {
  openSheet(`${COIN} Cash`, `<label class="l" for="cAmt">Cash you have now (${esc(db.settings.currency)})</label><input id="cAmt" type="number" inputmode="decimal" min="0" value="${db.inventory.cash}">
    <label class="l" for="cNote">Note (optional)</label><input id="cNote" placeholder="e.g. paid rent, salary">
    <div class="actions"><button class="btn gold" id="cGo">Save</button></div>`, 'cash');
  $('#cGo').onclick = () => { if (act(() => C.setCash(db, val('cAmt'), val('cNote')), 'Cash updated', true)) closeSheet(); };
  setTimeout(() => $('#cAmt')?.select(), 250);
}
function historySheet() {
  const T = { sale: '💰 Sold', cash: '🪙 Cash', add: '＋ Added', lost: '❔ Lost', given: '🎁 Given away', revalue: '✎ Revalued', delete: '🗑 Deleted' };
  openSheet('📒 Inventory history', db.inventory.tx.length ? db.inventory.tx.slice(0, 100).map(t => `<div class="item" style="cursor:default"><div class="grow"><div class="ttl">${T[t.type] || t.type}${t.itemName ? ' · ' + esc(t.itemName) : ''}${t.qty > 1 ? ' ×' + t.qty : ''}</div>
    <div class="tiny muted">${new Date(t.date).toLocaleString()}${t.note ? ' · ' + esc(t.note) : ''}</div></div>
    <div style="text-align:right" class="small">${t.type === 'sale' ? '+' + money(t.amount) : t.type === 'cash' ? (t.amount >= 0 ? '+' : '−') + money(Math.abs(t.amount)) : t.type === 'revalue' ? `${n0(t.before)} → ${n0(t.after)}` : ''}</div></div>`).join('') : '<div class="empty">No history yet.</div>', 'history');
}

// ------------------------------------------------------------ settings & backup
async function exportBackup() {
  const name = `rpg-portal-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const text = JSON.stringify(C.makeBackup(db), null, 2);
  const file = new File([text], name, { type: 'application/json' });
  const done = () => { db.settings.lastBackupAt = C.nowISO(); save(); render(); toast('Backup saved'); };
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'RPG Portal backup' }); return done(); }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
  done();
}
function restorePick() { const f = $('#fileIn'); f.value = ''; f.click(); }
async function restoreFile(file) {
  const r = C.readBackup(await file.text());
  if (r.error) return openSheet('⚠️ Can\'t restore', `<p>${esc(r.error)}</p><p class="small muted">Nothing was changed.</p>`, 'restore');
  const s = r.summary;
  openSheet('♻️ Restore backup?', `<dl class="kv"><dt>Made</dt><dd>${r.exportedAt ? new Date(r.exportedAt).toLocaleString() : 'unknown'}</dd>
    <dt>Skills</dt><dd>${s.skills}</dd><dt>Quests</dt><dd>${s.quests}</dd><dt>Activities</dt><dd>${s.logs}</dd><dt>Items</dt><dd>${s.items}</dd><dt>Cash</dt><dd>${money(s.cash)}</dd></dl>
    <div class="banner warn" style="margin-top:12px">This replaces everything on this phone. Your current data is kept as a safety copy until the next restore.</div>
    <div class="actions"><button class="btn ghost" onclick="A.close()">Cancel</button><button class="btn gold" id="rGo">Restore</button></div>`, 'restore');
  $('#rGo').onclick = () => {
    try { store.setItem('rpgPortal.beforeRestore', JSON.stringify(db)); } catch {}
    db = r.data; save(); closeSheet(); route = 'home'; render(); toast('Backup restored');
  };
}
async function storageStatus() {
  try { if (navigator.storage?.persisted) return (await navigator.storage.persisted()) ? 'Protected: iOS/browser will not clear it automatically.' : 'Not protected yet. The browser may clear it if storage runs low. Back up regularly.'; } catch {}
  return 'Unknown.';
}
// ------------------------------------------------------------ assessment import
async function copyInterview() {
  const p = C.interviewPrompt(db);
  try { await navigator.clipboard.writeText(p); toast('Prompt copied. Paste it into the Claude app.'); }
  catch {
    openSheet('🎙 Interviewer prompt', `<p class="small muted">Copy all of this text and paste it into a new chat in the Claude app.</p><textarea id="ipText" readonly style="min-height:50vh">${esc(p)}</textarea>`, 'iprompt');
    $('#ipText').select();
  }
}
function importSheet(prefill = '') {
  openSheet('🎙 Import assessment', `<p class="small muted">In Claude, after a round ends, type <b>CODE</b>. Copy the code block it sends, then paste it here.</p>
    <textarea id="asText" placeholder="Paste the code here" style="min-height:180px;font-family:ui-monospace,monospace;font-size:13px">${esc(prefill)}</textarea>
    <div class="err" id="asErr"></div>
    <div class="actions"><button class="btn ghost" id="asPaste">Paste</button><button class="btn gold" id="asCheck">Check code</button></div>`, 'import');
  $('#asPaste').onclick = async () => { try { $('#asText').value = await navigator.clipboard.readText(); } catch { toast('Long-press the box and tap Paste.', null, true); } };
  $('#asCheck').onclick = () => {
    const text = val('asText');
    const r = C.parseAssessment(text);
    if (r.error) return ($('#asErr').textContent = r.error);
    previewAssessment(r.data, text);
  };
}
function previewAssessment(a, raw) {
  const { changes, warnings } = C.planAssessment(db, a);
  openSheet(`🎙 ${esc(a.round || 'Assessment')}: review`, `
    ${a.summary ? `<p class="small">${esc(a.summary)}</p>` : ''}
    ${changes.length ? `<p class="small muted">Untick anything you don't agree with. You can also edit everything later.</p>
      ${changes.map(c => `<label class="check"><input type="checkbox" class="asPick" data-id="${c.id}" checked>
        <div class="grow"><div class="b">${esc(c.label)}</div>
        ${c.before != null ? `<div class="tiny muted">Before: ${esc(c.before)}</div>` : ''}<div class="small">${esc(c.after)}</div></div></label>`).join('')}`
      : '<div class="empty">Nothing new in this code.</div>'}
    ${warnings.length ? `<div class="banner warn" style="display:block;margin-top:12px">${warnings.map(w => `<div class="small">• ${esc(w)}</div>`).join('')}</div>` : ''}
    <div class="actions"><button class="btn ghost" id="asBack">Back</button>${changes.length ? '<button class="btn gold" id="asApply">Apply selected</button>' : ''}</div>`, 'preview');
  $('#asBack').onclick = () => importSheet(raw);
  if (!changes.length) return;
  $('#asApply').onclick = () => {
    const ids = [...document.querySelectorAll('.asPick:checked')].map(i => Number(i.dataset.id));
    const chosen = changes.filter(c => ids.includes(c.id));
    if (act(() => C.applyAssessment(db, a, chosen), `${chosen.length} change${chosen.length === 1 ? '' : 's'} applied`, true)) closeSheet();
  };
}

async function settingsSheet() {
  const st = await storageStatus();
  const T = C.RULES.tiers;
  openSheet('⚙️ Settings', `
    <label class="l" for="setName">Your name</label><input id="setName" value="${esc(db.settings.name)}">
    <label class="check" style="border:0"><input type="checkbox" id="setAuto" ${db.settings.autoApproveRoutine ? 'checked' : ''}><span>Add Routine XP automatically (Notable and Milestone always ask)</span></label>
    <div class="two"><div><label class="l" for="setRusty">"Rusty" after (days)</label><input id="setRusty" type="number" inputmode="numeric" min="7" value="${db.settings.rustyDays}"></div>
    <div><label class="l" for="setCur">Currency label</label><input id="setCur" value="${esc(db.settings.currency)}" maxlength="5" placeholder="e.g. €, $"></div></div>
    <div class="two"><div><label class="l" for="setStart">Starting level (1–99)</label><input id="setStart" type="number" inputmode="numeric" min="1" max="99" value="${db.settings.startLevel || 1}"></div>
    <div><label class="l" for="setWhy">Why that level</label><input id="setWhy" value="${esc(db.settings.startReason || '')}" placeholder="One line"></div></div>
    <p class="hint">Where you stood on the 1–100 life scale when you started. Your XP stacks on top of it.</p>
    <div class="actions"><button class="btn gold" id="setSave">Save settings</button></div>
    <h4>⚡ Today buttons</h4>
    <div class="actions"><button class="btn ghost" onclick="A.quickEdit()">Edit one-tap buttons (${(db.settings.quick || []).length})</button></div>
    <h4>🎙 Assessment</h4>
    <p class="small">Voice interview with the Claude app, in short rounds: ${C.ASSESSMENT_ROUNDS.map(r => C.roundDone(db, r) ? `<b style="color:var(--mint)">✓ ${esc(r)}</b>` : esc(r)).join(' · ')}</p>
    <div class="actions"><button class="btn gold" onclick="A.copyInterview()">Copy prompt</button><button class="btn ghost" onclick="A.importAssessment()">Import code</button></div>
    <p class="hint">The prompt includes what the app already knows, so copy a fresh one before each new Claude chat. Skip any question you'd rather not answer.</p>
    ${(db.assessments || []).length ? `<details><summary>Past imports (${db.assessments.length})</summary>${db.assessments.map(a => `<div class="small" style="padding:6px 0;border-bottom:1px solid #33425f"><b>${esc(a.round || 'Round')}</b> · ${day(a.date)}${a.summary ? `<br>${esc(a.summary)}` : ''}<br><span class="muted">${a.applied.map(esc).join(' · ') || 'nothing applied'}</span></div>`).join('')}</details>` : ''}
    <h4>Backup</h4>
    <p class="small">Last backup: <b>${db.settings.lastBackupAt ? new Date(db.settings.lastBackupAt).toLocaleString() : 'never'}</b></p>
    <div class="actions"><button class="btn gold" onclick="A.exportBackup()">⬇ Back up now</button><button class="btn ghost" onclick="A.restore()">♻️ Restore</button></div>
    <p class="hint">On iPhone, Back up opens the Share sheet: choose "Save to Files" (iCloud Drive works well). On Android it opens the share menu or saves to Downloads. Data lives only on this device; nothing is uploaded.</p>
    <p class="small">Storage: ${esc(st)}</p>
    <h4>XP rules v${C.RULES.version}</h4>
    <table class="rules">${Object.values(T).map(t => `<tr><td><b>${t.label}</b></td><td style="color:var(--gold)" class="b">+${t.xp}</td><td class="muted">${t.hint}</td></tr>`).join('')}</table>
    <p class="small muted">Practice levels: L2 at 100 XP, L3 at 300, L4 at 600, L5 at 1,000 (each step is +100 bigger). Proven levels never come from XP.</p>
    <details><summary>Rules changelog</summary>${C.RULES.changelog.map(c => `<p class="small"><b>v${c.version}</b> (${c.date}): ${esc(c.text)}</p>`).join('')}</details>
    <h4>About</h4><p class="small muted">RPG Portal ${C.APP_VERSION} · data schema ${db.schema}</p>
    <details><summary>Danger zone</summary><p class="small">Erase everything on this phone and start fresh. Back up first.</p>
      <input id="resetTxt" placeholder='Type RESET to confirm'><button class="btn danger full" style="margin-top:8px" id="resetGo">Erase all data</button></details>`, 'settings');
  $('#setSave').onclick = () => {
    act(() => {
      db.settings.name = val('setName').trim() || db.settings.name;
      db.settings.autoApproveRoutine = $('#setAuto').checked;
      db.settings.rustyDays = Math.max(7, Number(val('setRusty')) || 30);
      db.settings.currency = val('setCur').trim();
      db.settings.startLevel = Math.min(99, Math.max(1, Math.floor(Number(val('setStart')) || 1)));
      db.settings.startReason = val('setWhy').trim();
    }, 'Settings saved');
  };
  $('#resetGo').onclick = () => {
    if (val('resetTxt') !== 'RESET') return toast('Type RESET to confirm', null, true);
    try { store.setItem('rpgPortal.beforeReset', JSON.stringify(db)); } catch {}
    db = C.defaultData(); save(); closeSheet(); route = 'home'; render(); toast('Started fresh');
  };
}

// ------------------------------------------------------------ Today buttons editor
function quickEditSheet() {
  const qs = db.settings.quick || [];
  openSheet('⚡ Today buttons', `
    <p class="small muted">One tap logs a Routine entry (+${C.RULES.tiers.routine.xp} XP) for today. Tap again to undo.</p>
    <div class="panel tight">${qs.length ? qs.map((b, i) => `<div class="item" onclick="A.quickForm('${b.id}')"><div class="ico">${esc(b.emoji)}</div><div class="grow"><div class="ttl">${esc(b.label)}</div>
      <div class="tiny muted">${b.days.length ? b.days.map(d => C.DAY_NAMES[d]).join(', ') : 'Every day'}${b.skillIds.length ? ' · ' + b.skillIds.map(skillName).map(esc).join(', ') : ''}${b.questId && questOf(b.questId) ? ' · ' + esc(questOf(b.questId).name) : ''}</div></div>
      ${i ? `<button class="iconbtn" style="width:36px;height:36px;font-size:15px" onclick="event.stopPropagation();A.quickUp('${b.id}')" aria-label="Move up">↑</button>` : ''}<span class="chev">›</span></div>`).join('') : '<div class="empty" style="margin:10px 0">No buttons yet.</div>'}</div>
    <div class="actions"><button class="btn gold" onclick="A.quickForm()">＋ Add button</button></div>
    <label class="l" for="qTarget">Weekly target (days with at least one log)</label>
    <div class="row"><input id="qTarget" type="number" inputmode="numeric" min="1" max="7" value="${db.settings.weekTarget || 5}" style="width:90px"><button class="btn ghost sm" id="qTargetSave">Save</button></div>`, 'quick');
  $('#qTargetSave').onclick = () => act(() => { db.settings.weekTarget = Math.min(7, Math.max(1, Number(val('qTarget')) || 5)); }, 'Weekly target saved');
}
refreshers.quick = () => quickEditSheet();

function quickForm(id) {
  const b = (db.settings.quick || []).find(x => x.id === id) || { emoji: '', label: '', skillIds: [], questId: null, days: [] };
  const skills = db.skills.filter(s => !s.archived || b.skillIds.includes(s.id));
  const quests = db.quests.filter(q => q.status === 'Active' || q.status === 'Planned' || q.id === b.questId);
  openSheet(id ? 'Edit button' : 'New button', `
    <div class="two" style="grid-template-columns:80px 1fr"><div><label class="l" for="bEmoji">Icon</label><input id="bEmoji" value="${esc(b.emoji)}" placeholder="🎧" maxlength="8" style="text-align:center;font-size:22px;padding:7px"></div>
    <div><label class="l" for="bLabel">What you do</label><input id="bLabel" value="${esc(b.label)}" maxlength="40" placeholder="e.g. Vocab review"></div></div>
    ${skills.length ? `<label class="l">Skills</label><div class="chips" id="bSkills">${skills.map(s => `<button type="button" class="chip ${b.skillIds.includes(s.id) ? 'on' : ''}" data-id="${s.id}">${esc(s.icon)} ${esc(s.name)}</button>`).join('')}</div>` : ''}
    ${quests.length ? `<label class="l" for="bQuest">Quest (optional)</label><select id="bQuest"><option value="">None</option>${quests.map(q => `<option value="${q.id}" ${q.id === b.questId ? 'selected' : ''}>${esc(q.name)}</option>`).join('')}</select>` : ''}
    <label class="l">Show on (none = every day)</label><div class="chips" id="bDays">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button type="button" class="chip ${b.days.includes(d) ? 'on' : ''}" data-d="${d}">${C.DAY_NAMES[d]}</button>`).join('')}</div>
    <div class="err" id="bErr"></div>
    <div class="actions">${id ? `<button class="btn danger" id="bDel">Delete</button>` : ''}<button class="btn gold" id="bSave">Save button</button></div>`, 'quickForm');
  document.querySelectorAll('#bSkills .chip, #bDays .chip').forEach(c => (c.onclick = () => c.classList.toggle('on')));
  $('#bSave').onclick = () => {
    const label = val('bLabel').trim();
    if (!label) { $('#bErr').textContent = 'Name the action.'; return; }
    const nb = C.cleanButton(db, { id: id || undefined, emoji: val('bEmoji').trim(), label, questId: val('bQuest') || null,
      skillIds: [...document.querySelectorAll('#bSkills .chip.on')].map(c => c.dataset.id), days: [...document.querySelectorAll('#bDays .chip.on')].map(c => Number(c.dataset.d)) });
    if (act(() => { const qs = db.settings.quick; const i = qs.findIndex(x => x.id === nb.id); if (i >= 0) qs[i] = nb; else qs.push(nb); }, 'Button saved')) quickEditSheet();
  };
  if (id) $('#bDel').onclick = () => { if (!confirm(`Delete the "${b.label}" button? Its past logs stay.`)) return; if (act(() => { db.settings.quick = db.settings.quick.filter(x => x.id !== id); }, 'Button deleted', true)) quickEditSheet(); };
}

// ------------------------------------------------------------ profile
function profileSheet() {
  const xp = C.characterXP(db), lv = C.lifeLevel(db), av = db.settings.avatar || { id: 'hero', skin: 1 };
  const [, rank, rankDesc] = C.rankOf(lv.level), pc = C.pace(db), T = C.RULES.tiers;
  const maxStat = Math.max(100, ...db.stats.map(s => C.statXP(db, s.id)));
  const proven = db.skills.filter(s => !s.archived && s.proven && s.ladder[s.proven.index]).length;
  const done = db.quests.filter(q => q.status === 'Completed').length;
  const look = H.lookFor(lv.level), nextLook = H.LOOKS.find(l => l.level > lv.level);
  const start = db.settings.startLevel || 1;
  const curRank = C.rankOf(lv.level)[0];
  openSheet('Your character', `
    <div class="row" style="gap:14px;align-items:center">
      <div class="avatar big">${avatarSVG(88)}</div>
      <div class="grow"><div class="name" style="font-size:22px;font-weight:900">${esc(db.settings.name || 'Adventurer')}</div>
        <div class="b" style="color:var(--mint)">Level ${lv.level} · ${esc(rank)}</div>
        <div class="small muted">${esc(rankDesc)}</div></div>
    </div>
    <div class="bar gold" style="height:12px;margin-top:12px"><i style="width:${lv.pct}%"></i></div>
    <div class="row small" style="margin-top:6px"><span class="grow"><span class="xpsmall">${n0(lv.total - lv.floor)} / ${n0(lv.perLevel)} XP</span></span><b>${n0(lv.toNext)} XP to Level ${lv.level + 1}</b></div>
    <div class="panel" style="margin-top:10px;padding:10px 12px">
      <div class="small"><b>What one level means here:</b> ${n0(lv.perLevel)} XP ≈ ${n0(Math.ceil(lv.perLevel / T.routine.xp))} Routine taps, ${n0(Math.ceil(lv.perLevel / T.milestone.xp))} Milestones, or ${(lv.perLevel / T.life.xp).toFixed(1)} Life events.</div>
      <div class="small" style="margin-top:6px">${pc.perWeek ? `<b>Your pace:</b> ${n0(pc.perWeek)} XP a week (last 4 weeks), so Level ${lv.level + 1} in about <b>${pc.weeksToNext} week${pc.weeksToNext === 1 ? '' : 's'}</b>.` : 'Log for a week to see your pace.'}</div>
      <div class="tiny muted" style="margin-top:6px">${start > 1 ? `Started at Level ${start}${db.settings.startReason ? `: ${esc(db.settings.startReason)}` : ''}. ` : ''}${n0(xp)} XP earned in the app.</div>
    </div>
    <div class="kpis">
      <div><b>🔥 ${C.streak(db)}</b><span>day streak</span></div>
      <div><b>${C.daysThisWeek(db)}/${db.settings.weekTarget || 5}</b><span>days this week</span></div>
      <div><b>${proven}</b><span>proven skills</span></div>
      <div><b>${done}</b><span>quests done</span></div>
    </div>
    <h4>Life scale</h4>
    <div class="ladder">${C.RANKS.slice().reverse().map(([l, t, d]) => `<div class="rung ${l === curRank ? 'on' : l < lv.level ? 'past' : ''}"><span class="lv">${l}</span><span class="grow"><b>${esc(t)}</b> <span class="muted">${esc(d)}</span></span>${l === curRank ? `<span class="you">You · ${lv.level}</span>` : ''}</div>`).join('')}</div>
    <p class="hint">Just for fun: a way to gauge where you stand, not a judgement. Each level needs ${C.CHARACTER_STEP} XP more than the one before, so higher levels take longer.</p>
    <h4>Stats</h4>
    <div class="panel tight">${db.stats.map(s => { const v = C.statXP(db, s.id); return `<div class="item" onclick="A.stat('${s.id}')"><div class="ico">${s.icon}</div><div class="grow">
      <div class="row"><span class="ttl grow">${esc(s.name)}</span><span class="xpsmall">${n0(v)} XP</span></div>
      <div class="bar"><i style="width:${Math.round((v / maxStat) * 100)}%"></i></div>
      <div class="tiny muted clamp2" style="margin-top:4px">${esc(s.note)}</div>${s.confidence && s.confidence !== 'Not assessed' ? `<span class="tag dim">${esc(s.confidence)} confidence</span>` : ''}</div><span class="chev">›</span></div>`; }).join('')}</div>
    <h4>Your look</h4>
    <div class="row looks">
      <div class="lookcard on">${avatarSVG(72)}<b>${esc(look.name)}</b><span>${esc(look.desc)}</span></div>
      ${nextLook ? `<div class="lookcard next">${avatarSVG(72, nextLook.level)}<b>Level ${nextLook.level}: ${esc(nextLook.name)}</b><span>${esc(nextLook.desc)}</span></div>` : ''}
    </div>
    <p class="hint">Your hero's gear upgrades at every rank of the life scale.</p>
    <label class="l">Skin tone</label><div class="row" style="gap:8px">${H.HERO_SKINS.map((k, i) => `<button class="swatch ${i === (av.skin ?? 1) ? 'on' : ''}" style="background:${k.S}" onclick="A.setSkin(${i})" aria-label="${k.name}"></button>`).join('')}</div>
    <div class="actions"><button class="btn ghost" onclick="A.settings()">Edit name, starting level & settings</button></div>`, 'profile');
}
refreshers.profile = () => profileSheet();

// ------------------------------------------------------------ actions (called from markup)
const A = {
  go: r => { route = r; closeSheet(); render(); window.scrollTo(0, 0); },
  close: closeSheet,
  log: pre => logSheet(pre || {}),
  logDetail, correct: correctSheet,
  approve: id => { act(() => C.approveLog(db, id), 'Approved', true); },
  reject: id => { const r = prompt('Reason (optional):', ''); if (r === null) return; act(() => C.rejectLog(db, id, r), 'Rejected', true); },
  voidLog: id => { const r = prompt('Why remove it? (kept in history)', 'Logged by mistake'); if (r === null) return; act(() => C.voidLog(db, id, r), 'Removed', true); },
  skill: skillSheet, newSkill: () => skillForm(), editSkill: id => skillForm(id), proven: provenSheet, weights: weightsSheet, stat: statSheet,
  archive: id => { const s = db.skills.find(x => x.id === id); act(() => { s.archived = !s.archived; }, s.archived ? 'Unarchived' : 'Archived', true); },
  toggleArchived: () => { ui.showArchived = !ui.showArchived; render(); },
  goal: (sid, gid, on) => {
    const g = db.skills.find(x => x.id === sid).goals.find(x => x.id === gid);
    if (on) goalEvidenceSheet(sid, gid);
    else act(() => { g.done = false; }, 'Goal unchecked', true);
  },
  addGoal: sid => { const t = val('newGoal').trim(); if (!t) return; act(() => db.skills.find(x => x.id === sid).goals.push({ id: C.uid(), text: t, done: false })); },
  delGoal: (sid, gid) => { const s = db.skills.find(x => x.id === sid); act(() => { s.goals = s.goals.filter(g => g.id !== gid); }, 'Goal deleted', true); },
  quest: questSheet, newQuest: parentId => questForm(null, parentId), editQuest: id => questForm(id),
  questFilter: f => { ui.quests = f; render(); },
  obj: (qid, oid, on) => act(() => { questOf(qid).objectives.find(o => o.id === oid).done = on; }),
  addObj: qid => { const t = val('newObj').trim(); if (!t) return; act(() => questOf(qid).objectives.push({ id: C.uid(), text: t, done: false })); setTimeout(() => $('#newObj')?.focus(), 50); },
  delObj: (qid, oid) => { const q = questOf(qid); act(() => { q.objectives = q.objectives.filter(o => o.id !== oid); }, 'Objective deleted', true); },
  completeQuest: id => {
    const q = questOf(id);
    if (!act(() => C.completeQuest(db, id))) return;
    logSheet({ header: `Quest complete: ${q.name}! Log a Milestone for it, or close this to skip.`, text: `Completed quest: ${q.name}`, tier: 'milestone', questId: id, kind: 'quest' });
  },
  abandon: id => {
    const q = questOf(id);
    if (!confirm(`Abandon "${q.name}"?`)) return;
    if (!act(() => { q.status = 'Abandoned'; })) return;
    logSheet({ header: 'Quest abandoned. If you learned something real from it, log that. Otherwise close this.', text: `Lessons from "${q.name}": `, tier: 'notable', questId: id, kind: 'quest' });
  },
  reopen: id => act(() => { const q = questOf(id); q.status = 'Active'; q.completedAt = null; }, 'Reopened', true),
  delQuest: id => {
    const q = questOf(id), n = C.descendants(db, id).length;
    if (!confirm(`Delete "${q.name}"${n ? ` and its ${n} sub-quest${n > 1 ? 's' : ''}` : ''}? Logged XP stays.`)) return;
    if (act(() => C.deleteQuest(db, id), 'Quest deleted', true)) closeSheet();
  },
  item: itemSheet, newItem: () => itemForm(), editItem: id => itemForm(id), sell: sellSheet, dispose: disposeSheet, cash: cashSheet, history: historySheet,
  delItem: id => { const i = db.inventory.items.find(x => x.id === id); if (!confirm(`Delete "${i.name}"? Use this only for mistakes.`)) return; if (act(() => C.deleteItem(db, id), 'Item deleted', true)) closeSheet(); },
  activityFilter: f => { ui.activity = f; render(); },
  settings: settingsSheet, exportBackup, restore: restorePick,
  copyInterview, importAssessment: () => importSheet(),
  dismissProblem: () => { loadProblem = ''; render(); },
  quick: id => {
    const r = act(() => C.quickTap(db, id));
    if (!r) return;
    navigator.vibrate?.(15);
    toast(r.undone ? `Undone: ${r.log.text}` : `+${r.log.xp} XP · ${r.log.text}`);
  },
  quickEdit: quickEditSheet, quickForm: id => quickForm(id),
  quickUp: id => { const qs = db.settings.quick, i = qs.findIndex(x => x.id === id); if (i > 0) act(() => { [qs[i - 1], qs[i]] = [qs[i], qs[i - 1]]; }); },
  profile: profileSheet,
  setSkin: i => act(() => { db.settings.avatar = { ...(db.settings.avatar || { id: 'hero' }), skin: i }; }),
  update: () => { if (updateWorker) updateWorker.postMessage('skipWaiting'); else location.reload(); },
};
window.A = A;

// ------------------------------------------------------------ wiring
document.querySelectorAll('nav.tabs [data-go]').forEach(b => (b.onclick = () => A.go(b.dataset.go)));
$('#logBtn').onclick = () => logSheet();
$('#settingsBtn').onclick = () => settingsSheet();
$('#scrim').addEventListener('click', e => { if (e.target.id === 'scrim') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
$('#fileIn').onchange = e => { const f = e.target.files[0]; if (f) restoreFile(f); };
render();

// ask the browser to keep our storage (iOS 17+/Chrome); harmless if unsupported
try { navigator.storage?.persist?.(); } catch {}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
  navigator.serviceWorker.register('./sw.js').then(reg => {
    const offer = w => { updateWorker = w; render(); };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
}
