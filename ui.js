'use strict';
/* ============================================================
   Data Vault — views, events, boot
   ============================================================ */

var $app, $bar, $brand, $foot;

function h(html){ return html; }

function header(){
  var r = S.route.name;
  var bar = document.getElementById('bar');
  bar.style.display = 'flex';
  document.getElementById('brand').textContent = t('app');
  var home = document.getElementById('btnHome');
  var lock = document.getElementById('btnLock');
  if(r === 'lock' || r === 'setup' || r === 'restore'){
    home.style.display = 'none';
    lock.style.display = 'none';
    return;
  }
  lock.style.display = '';
  lock.textContent = t('lock');
  if(r === 'list'){ home.style.display = 'none'; }
  else { home.style.display = ''; home.textContent = '‹ ' + t('projects'); }
}

function render(){
  header();
  var r = S.route;
  if(r.name === 'lock') return viewLock();
  if(r.name === 'setup') return viewSetup();
  if(r.name === 'restore') return viewRestore();
  if(r.name === 'list') return viewList();
  if(r.name === 'project') return viewProject(r.id);
  if(r.name === 'edit') return viewEdit(r.id);
  if(r.name === 'settings') return viewSettings();
  viewList();
}

/* ---------------- lock ---------------- */
function viewLock(){
  $app.innerHTML =
    '<div class="lockwrap">' +
      '<div class="lockicon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10.5" width="16" height="10.5" rx="2.6"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/></svg></div>' +
      '<div class="center"><h1>' + esc(t('app')) + '</h1>' +
      '<p class="muted">' + esc(t('lockTitle')) + '</p></div>' +
      '<div class="card">' +
        '<label for="pc">' + esc(t('passcode')) + '</label>' +
        '<div style="display:flex;gap:8px;align-items:stretch">' +
          '<input id="pc" type="password" inputmode="text" autocomplete="current-password" dir="ltr" style="flex:1" value="' + esc(S.pcKeep || '') + '">' +
          '<button class="ghost" id="peek" type="button" style="padding:0 12px;font-size:14px">' + esc(S.lang === 'en' ? 'Show' : 'إظهار') + '</button>' +
        '</div>' +
        (S.err ? '<div class="err">' + esc(S.err) + '</div>' : '') +
        '<button class="primary" id="go">' + esc(t('open')) + '</button>' +
        (S.errKind ? '<div class="note" style="margin-top:12px">' +
          esc(S.lang==='en'
            ? 'You can try the passcode again. If it still does not open, reset this device: it clears only the passcode and key stored here, and the projects on the server stay as they are. Then open the vault from the server with the sync key.'
            : 'جرّب كلمة السر تاني. ولو لسه مش بتفتح، اعمل «إعادة الضبط على الجهاز ده»: بتمسح كلمة السر والمفتاح المتخزنين على الجهاز ده بس، والمشاريع اللي على السيرفر زي ما هي. بعدها افتح من السيرفر بمفتاح المزامنة.') +
          '<div style="margin-top:10px"><button class="ghost" id="reset" style="width:100%">' + esc(t('resetDevice')) + '</button></div>' +
        '</div>' : '') +
        '<div class="center" style="margin-top:10px">' +
          '<button class="link" id="forgot">' + esc(t('openFromServer')) + '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  var pc = document.getElementById('pc');
  setTimeout(function(){ try{ pc.focus(); }catch(e){} }, 120);
  var pk = document.getElementById('peek');
  if(pk) pk.onclick = function(){
    var show = pc.type === 'password';
    pc.type = show ? 'text' : 'password';
    pk.textContent = show ? (S.lang === 'en' ? 'Hide' : 'إخفاء') : (S.lang === 'en' ? 'Show' : 'إظهار');
    try { pc.focus(); }catch(e){}
  };
  document.getElementById('go').onclick = doUnlock;
  pc.onkeydown = function(e){ if(e.key === 'Enter') doUnlock(); };
  var rb = document.getElementById('reset');
  if(rb) rb.onclick = resetDevice;
  document.getElementById('forgot').onclick = function(){
    S.err = null; S.errKind = null; S.route = { name:'restore' }; render();
  };
}

function resetDevice(){
  if(!confirm(t('resetQ'))) return;
  authClear(); lsDel(LS.cache); lsDel(LS.pending);
  S.token = null; S.kek = null; S.dek = null; S.content = null; S.sha = null;
  S.vault = null; S.err = null; S.errKind = null; S.draft = null; S.pcKeep = null;
  S.route = { name:'setup' };
  render();
}

var FAILS = 0;
async function doUnlock(){
  var pc = document.getElementById('pc');
  var v = pc.value || '';
  if(!v) return;
  if(FAILS >= 6){
    S.err = t('tooMany');
    render();
    setTimeout(function(){ FAILS = 0; }, 30000);
    return;
  }
  var btn = document.getElementById('go');
  btn.disabled = true;
  S.err = null;
  S.errKind = null;
  try {
    await unlockDevice(v);
    FAILS = 0;
    S.pcKeep = null;
    S.route = { name:'list' };
    render();
    if(S.authRepaired){
      S.authRepaired = false;
      toast(S.lang === 'en'
        ? 'Opened. This device is set up with your passcode again.'
        : 'فتح. الجهاز ده اتظبط على كلمة السر تاني.');
    } else if(S.needsToken){
      S.needsToken = false;
      toast(S.lang === 'en'
        ? 'Opened. To save edits, type the sync key again in Settings.'
        : 'فتح. عشان التعديلات تتحفظ، اكتب مفتاح المزامنة تاني من الإعدادات.');
    }
  } catch(e){
    FAILS++;
    S.pcKeep = v;
    var m = String(e.message);
    if(m.indexOf('offline') >= 0 || m.indexOf('Failed to fetch') >= 0 || m.indexOf('NetworkError') >= 0 || m.indexOf('Load failed') >= 0){
      S.errKind = 'net';
      S.err = (S.lang === 'en'
        ? 'No connection to the server. The passcode was not checked. Check your internet and try again.'
        : 'مش قادرين نوصل بالسيرفر. كلمة السر مااتفحصتش. اتأكد من النت وجرّب تاني.');
    } else if(m.indexOf('wrap-mismatch') >= 0){
      S.errKind = 'mismatch';
      S.err = (S.lang==='en'
        ? 'That passcode is right for this device, but the vault on the server is locked with a different passcode.'
        : 'كلمة السر دي صح على الجهاز ده، بس الملف اللي على السيرفر متقفل بكلمة سر تانية.');
    } else if(m.indexOf('no-wrap') >= 0){
      S.errKind = 'mismatch';
      S.err = (S.lang==='en'
        ? 'The file on the server is not locked with a passcode yet.'
        : 'الملف اللي على السيرفر مش متقفل بكلمة سر لسه.');
    } else if(m.indexOf('vault missing') >= 0){
      S.errKind = 'missing';
      S.err = (S.lang==='en' ? 'The vault file was not found.' : 'ملف الداتا فولت مش موجود على السيرفر.');
    } else {
      S.errKind = 'pass';
      S.err = t('wrongPass');
    }
    render();
  }
}

/* ---------------- setup ---------------- */
function viewSetup(){
  $app.innerHTML =
    '<div class="lockwrap" style="margin-top:4vh">' +
      '<div class="lockicon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10.5" width="16" height="10.5" rx="2.6"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/></svg></div>' +
      '<div class="center"><h1>' + esc(t('setupTitle')) + '</h1>' +
      '<p class="muted">' + esc(t('setupIntro')) + '</p></div>' +
      '<div class="card">' +
        '<label for="p1">' + esc(t('passcode')) + '</label>' +
        '<input id="p1" type="password" autocomplete="new-password" dir="ltr" placeholder="' + esc(t('passRule')) + '">' +
        '<label for="p2">' + esc(t('newPass2')) + '</label>' +
        '<input id="p2" type="password" autocomplete="new-password" dir="ltr">' +
        '<label for="tk">' + esc(t('syncToken')) + '</label>' +
        '<textarea id="tk" dir="ltr" style="min-height:70px" spellcheck="false"></textarea>' +
        '<div class="muted small">' + esc(t('tokenHelp')) + '</div>' +
        (S.err ? '<div class="err">' + esc(S.err) + '</div>' : '') +
        '<button class="primary" id="go">' + esc(t('save')) + '</button>' +
        (S.mismatch ? '<button class="ghost" id="empty" style="width:100%;margin-top:8px">' + esc(t('startEmpty')) + '</button>' : '') +
        '<div class="center" style="margin-top:10px">' +
          '<button class="link" id="restore">' + esc(t('restoreTitle')) + '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  document.getElementById('go').onclick = doSetup;
  var em = document.getElementById('empty');
  if(em) em.onclick = function(){ S.allowEmpty = true; S.mismatch = false; S.err = null; doSetup(); };
  document.getElementById('restore').onclick = function(){ S.err = null; S.mismatch = false; S.route = { name:'restore' }; render(); };
}

async function doSetup(){
  var p1 = document.getElementById('p1').value || '';
  var p2 = document.getElementById('p2').value || '';
  var tk = (document.getElementById('tk').value || '').trim();
  if(p1.length < 6){ S.err = t('passShort'); render(); return; }
  if(p1 !== p2){ S.err = t('passDiff'); render(); return; }
  if(!tk){ S.err = t('needTok'); render(); return; }
  var btn = document.getElementById('go');
  btn.disabled = true; btn.textContent = t('saving');
  S.err = null;
  try {
    await setupVault(p1, tk, S.allowEmpty ? { empty:true } : {});
    S.allowEmpty = false; S.mismatch = false;
    S.route = { name:'list' };
    render();
    toast(t('saved'));
  } catch(e){
    var m = String(e.message);
    if(m.indexOf('exists') >= 0){
      S.err = (S.lang==='en' ? 'A vault already exists for this account. Use "Restore on this device" below.' : 'فيه ملف داتا فولت موجود بالفعل. استخدم «استعادة على الجهاز ده» تحت.');
      render(); return;
    }
    if(m.indexOf('token-mismatch') >= 0){      S.mismatch = true;
      S.err = (S.lang==='en' ? 'This key does not open the starting copy. Paste the key from your link, or start empty and the projects can be restored later.' : 'المفتاح ده مش بيفتح النسخة الأولية. الزق المفتاح اللي جالك في اللينك، أو ابدأ فاضي والمشاريع تترجع بعدين.');
      render(); return;
    }
    if(m.indexOf('offline') >= 0 || m.indexOf('Failed to fetch') >= 0 || m.indexOf('NetworkError') >= 0 || m.indexOf('Load failed') >= 0){
      S.err = (S.lang==='en'
        ? 'No connection to the server. Check your internet and try again. Nothing was saved.'
        : 'مش قادرين نوصل بالسيرفر. اتأكد من النت وجرّب تاني. مفيش حاجة اتخزنت.');
      render(); return;
    }
    S.err = (m.indexOf('401') >= 0 || m.indexOf('Bad credentials') >= 0) ? t('tokBad') : m;
    render();
  }
}

/* ---------------- restore ---------------- */
function viewRestore(){
  $app.innerHTML =
    '<div class="lockwrap" style="margin-top:4vh">' +
      '<div class="lockicon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg></div>' +
      '<div class="center"><h1>' + esc(t('restoreTitle')) + '</h1>' +
      '<p class="muted">' + esc(t('restoreIntro')) + '</p></div>' +
      '<div class="card">' +
        '<label for="p1">' + esc(t('passcode')) + '</label>' +
        '<input id="p1" type="password" dir="ltr">' +
        '<div class="hint" id="hp" style="color:#b71c1c;font-size:13px;min-height:18px"></div>' +
        '<label for="tk">' + esc(t('syncToken')) + '</label>' +
        '<textarea id="tk" dir="ltr" style="min-height:70px" spellcheck="false"></textarea>' +
        '<div class="hint" id="ht" style="color:#b71c1c;font-size:13px;min-height:18px"></div>' +
        (S.err ? '<div class="err">' + esc(S.err) + '</div>' : '') +
        '<button class="primary" id="go">' + esc(t('open')) + '</button>' +
        '<div class="center" style="margin-top:10px">' +
          '<button class="link" id="back">' + esc(S.lang==='en'?'Back':'رجوع') + '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  document.getElementById('back').onclick = function(){
    S.err = null; S.route = { name: authLoad() ? 'lock' : 'setup' }; render();
  };
  var p1 = document.getElementById('p1'), tk1 = document.getElementById('tk');
  function checkRestore(showAll){
    var hp = document.getElementById('hp'), ht = document.getElementById('ht');
    if(!hp || !ht) return false;
    var missP = (p1.value || '').length < 6;
    var missT = !(tk1.value || '').trim();
    hp.textContent = (showAll && missP) ? (S.lang === 'en' ? 'Type your passcode (6 characters or more).' : 'اكتب كلمة السر (٦ حروف أو أرقام على الأقل).') : '';
    ht.textContent = (showAll && missT) ? (S.lang === 'en' ? 'Paste the sync key here.' : 'الزق مفتاح المزامنة هنا.') : '';
    return !(missP || missT);
  }
  p1.oninput = function(){ checkRestore(true); };
  tk1.oninput = function(){ checkRestore(true); };
  document.getElementById('go').onclick = async function(){
    if(!checkRestore(true)){
      S.err = (S.lang === 'en' ? 'Two fields are needed: the passcode and the sync key.' : 'محتاج الحاجتين: كلمة السر ومفتاح المزامنة. الحقل الناقص مكتوب تحته.');
      render();
      var hp2 = document.getElementById('hp'), ht2 = document.getElementById('ht');
      if(hp2) hp2.textContent = ((document.getElementById('p1').value || '').length < 6) ? (S.lang === 'en' ? 'Type your passcode (6 characters or more).' : 'اكتب كلمة السر (٦ حروف أو أرقام على الأقل).') : '';
      if(ht2) ht2.textContent = !(document.getElementById('tk').value || '').trim() ? (S.lang === 'en' ? 'Paste the sync key here.' : 'الزق مفتاح المزامنة هنا.') : '';
      return;
    }
    var p = p1.value || '';
    var tk = (document.getElementById('tk').value || '').trim();
    if(p.length < 6 || !tk){ S.err = (!tk ? t('needTok') : t('passShort')); render(); return; }
    this.disabled = true;    S.err = null;
    try {
      await restoreDevice(p, tk);
      S.route = { name:'list' };
      render();
    } catch(e){
      var m2 = String(e.message);
      if(m2.indexOf('no-wrap') >= 0){
        S.err = (S.lang==='en'
          ? 'The file on the server is not locked with a passcode, so there is nothing to restore with a passcode. Go back and use "Reset this device", then set up again with the sync key.'
          : 'الملف اللي على السيرفر مش متقفل بكلمة سر، فمفيش حاجة تتعمل استعادة بكلمة سر. ارجع واستخدم «إعادة الضبط على الجهاز ده»، وبعدها ابدأ بمفتاح المزامنة.');
      } else if(m2.indexOf('wrong-pass') >= 0 || m2.indexOf('operation') >= 0 || m2.indexOf('OperationError') >= 0 || m2.indexOf('decrypt') >= 0 || m2.indexOf('wrap-mismatch') >= 0){
        S.err = t('wrongPass');
      } else {
        S.err = m2;
      }
      render();
    }
  };
}

/* ---------------- list ---------------- */
function syncChip(){
  if(!S.token) return '<span class="badge">' + esc(S.lang === 'en' ? 'Sync key needed' : 'محتاج مفتاح المزامنة') + '</span>';
  if(S.offline) return '<span class="badge">' + esc(t('offlineMsg')) + '</span>';
  if(S.dirty) return '<span class="badge">' + esc(t('unsynced')) + '</span>';
  return '<span class="badge">' + esc(t('synced')) + '</span>';
}

function dspan(iso){
  if(!iso) return '';
  return '<span dir="ltr" style="unicode-bidi:isolate;display:inline-block">' + esc(fmtDate(iso)) + '</span>';
}

function taskNum(p){
  var cands = [];
  if(p && p.name){ if(p.name.ar) cands.push(p.name.ar); if(p.name.en) cands.push(p.name.en); }
  for(var i = 0; i < cands.length; i++){
    var m = String(cands[i]).match(/^\s*task\s*[#-]?\s*(\d+)/i);
    if(m) return parseInt(m[1], 10);
  }
  return null;
}

function sortSiblings(list){
  var arr = list.slice();
  arr.sort(function(a, b){
    var ao = (typeof a.order === 'number'), bo = (typeof b.order === 'number');
    if(ao && bo) return a.order - b.order;
    if(ao) return -1;
    if(bo) return 1;
    var an = taskNum(a), bn = taskNum(b);
    if(an !== null && bn !== null) return an - bn;
    if(an !== null) return -1;
    if(bn !== null) return 1;
    return 0;
  });
  return arr;
}

function siblingsOf(p){
  return sortSiblings(((S.content && S.content.projects) || []).filter(function(x){
    return (x.parent || '') === (p.parent || '');
  }));
}

async function moveProject(id, dir){
  var p = findProject(id);
  if(!p) return;
  var sib = siblingsOf(p);
  var i = -1;
  for(var k = 0; k < sib.length; k++) if(sib[k].id === id) i = k;
  if(i < 0) return;
  var j = dir === 'up' ? i - 1 : i + 1;
  if(j < 0 || j >= sib.length) return;
  var tmp = sib[i]; sib[i] = sib[j]; sib[j] = tmp;
  for(var n = 0; n < sib.length; n++) sib[n].order = n;
  p.updated = new Date().toISOString();
  S.dirty = true;
  render();
  try { await saveContent(); S.dirty = false; render(); toast(t('saved')); }
  catch(e){ toast(String(e.message)); }
}

function viewList(){
  var ps = (S.content && S.content.projects) || [];
  var out = '<div class="card">' +
      '<div class="row"><h1 class="grow" style="margin:0">' + esc(t('projects')) + '</h1>' + syncChip() + '</div>' +
      '<div class="muted small">' + esc(t('tagline')) + '</div>' +
      (S.dirty ? '<div class="warn">' + esc(t('unsynced')) + ' <button class="link" id="resync">' + esc(t('retry')) + '</button></div>' : '') +
      (S.offline ? '<div class="warn">' + esc(t('offlineMsg')) + '</div>' : '') +
    '</div>';

  if(!ps.length){
    out += '<div class="card center"><p class="section-empty">' + esc(t('noProjects')) + '</p></div>';
  } else {
    var byId = {};
    for(var pi = 0; pi < ps.length; pi++) byId[ps[pi].id] = ps[pi];
    var kids = {};
    for(var pj = 0; pj < ps.length; pj++){
      var p = ps[pj];
      var par = (p.parent && byId[p.parent] && p.parent !== p.id) ? p.parent : '';
      if(!kids[par]) kids[par] = [];
      kids[par].push(p);
    }
    var seen = {};
    function projRow(p, depth){
      if(seen[p.id]) return '';
      seen[p.id] = 1;
      var st = tx(p.status) || t('empty');
      var html = '<button class="proj' + (depth ? ' child' : '') + '" data-open="' + esc(p.id) + '"' +
          (depth ? ' style="margin-inline-start:' + (depth * 16) + 'px;width:calc(100% - ' + (depth * 16) + 'px)"' : '') + '>' +
        '<div class="name">' + esc(tx(p.name) || '—') + '</div>' +
        (tx(p.tag) ? '<div class="tag">' + esc(tx(p.tag)) + '</div>' : '') +
        '<div class="st">' + esc(st) + '</div>' +
        '<div class="meta">' + esc(t('updated')) + ' ' + dspan(p.updated) + '</div>' +
      '</button>';
      var cs = sortSiblings(kids[p.id] || []);
      for(var k = 0; k < cs.length; k++) html += projRow(cs[k], depth + 1);
      return html;
    }
    var roots = sortSiblings(kids[''] || []);
    for(var r = 0; r < roots.length; r++) out += projRow(roots[r], 0);
  }
  out += '<button class="ghost" id="add" style="width:100%;margin-top:4px">+ ' + esc(t('newProject')) + '</button>' +
         '<div class="center" style="margin-top:14px"><button class="link" id="settings">' + esc(t('settings')) + '</button></div>';
  $app.innerHTML = out;
  var b = document.getElementById('add');
  if(b) b.onclick = function(){ S.route = { name:'edit', id:null }; S.draft = newProject(); render(); };
  var s = document.getElementById('settings');
  if(s) s.onclick = function(){ S.route = { name:'settings' }; render(); };
  var rs = document.getElementById('resync');
  if(rs) rs.onclick = resync;
  var opens = document.querySelectorAll('[data-open]');
  for(var i=0;i<opens.length;i++){
    opens[i].onclick = function(){ S.route = { name:'project', id: this.getAttribute('data-open') }; render(); };
  }
}

async function resync(){
  if(!S.dirty) return;
  try {
    await saveContent();
    toast(t('saved'));
  } catch(e){
    toast(String(e.message));
  }
  render();
}

/* ---------------- project ---------------- */
function sec(titleKey, bodyHtml){
  return '<h3>' + esc(t(titleKey)) + '</h3>' + (bodyHtml || '<div class="section-empty">' + esc(t('empty')) + '</div>');
}

function viewProject(id){
  var p = findProject(id);
  if(!p){ S.route = { name:'list' }; return render(); }
  var decisions = (p.decisions || []).map(function(d){
    var s = tx(d); return s ? '<li>' + esc(s) + '</li>' : '';
  }).join('');
  var links = (p.links || []).map(function(l){
    if(!l) return '';
    var lab = tx(l.label);
    if(l.projects && l.projects.length){
      var names = l.projects.map(function(pid){
        var tp = findProject(pid);
        if(!tp) return '';
        return '<button class="link" data-goto="' + esc(pid) + '" style="font-size:15px;padding:0;vertical-align:baseline">' + esc(tx(tp.name)) + '</button>';
      }).filter(function(s){ return !!s; }).join('، ');
      if(!names) return '';
      return '<li>' + (lab ? esc(lab) + ' ' : '') + names + '</li>';
    }
    if(l.project && findProject(l.project)){
      return '<li><button class="link" data-goto="' + esc(l.project) + '" style="font-size:15px;padding:0;text-align:start">' + esc(lab) + '</button></li>';
    }
    if(!l.url) return lab ? '<li>' + esc(lab) + '</li>' : '';
    return '<li><a class="lnk" href="' + esc(safeUrl(l.url)) + '" target="_blank" rel="noopener">' +
           esc(lab || l.url) + '</a>' +
           (l.showUrl ? '<span class="who" dir="ltr" style="word-break:break-all">' + esc(l.url) + '</span>' : '') + '</li>';
  }).join('');
  var waiting = (p.waiting || []).map(function(w){
    var what = tx(w.what), who = tx(w.who);
    if(!what && !who) return '';
    return '<li>' + esc(what || '—') + (who ? '<span class="who">' + esc(t('who')) + ': ' + esc(who) + '</span>' : '') + '</li>';
  }).join('');

  var st = tx(p.status);
  var nx = tx(p.next);

  var par = (p.parent && findProject(p.parent)) ? findProject(p.parent) : null;
  var chain = [];
  var walk = par, wguard = 0;
  while(walk && wguard++ < 50){
    chain.unshift(walk);
    walk = (walk.parent && findProject(walk.parent) && walk.parent !== walk.id) ? findProject(walk.parent) : null;
  }
  var crumb = chain.map(function(a){
    return '<button class="link" data-goto="' + esc(a.id) + '" style="font-size:13px;padding:0">' + esc(tx(a.name) || '—') + '</button>';
  }).join(' <span style="color:#98a2b3">‹</span> ');
  var kidsOf = ((S.content && S.content.projects) || []).filter(function(x){ return x.parent === p.id && x.id !== p.id; });
  var kidsHtml = kidsOf.map(function(c){
    return '<li><button class="link" data-goto="' + esc(c.id) + '" style="font-size:15px;padding:0;text-align:start">' + esc(tx(c.name) || '—') + '</button>' +
      (tx(c.tag) ? '<span class="who">' + esc(tx(c.tag)) + '</span>' : '') + '</li>';
  }).join('');

  var files = (p.files || []).map(function(f){
    return '<li><div class="row">' +
      '<button class="link grow" data-open-file="' + esc(f.id) + '" style="text-align:start;text-decoration:none;color:#1565c0;font-size:15px">' + esc(f.name) + '</button>' +
      '<button class="link" data-del-file="' + esc(f.id) + '">' + esc(t('remove')) + '</button></div>' +
      '<span class="who">' + esc(humanSize(f.size || 0)) + ' · ' + dspan(f.added) + '</span></li>';
  }).join('');

  $app.innerHTML =
    '<div class="card">' +
      (crumb ? '<div class="tiny">' + esc(t('subOf')) + ' ' + crumb + '</div>' : '') +
      '<div class="row"><h1 class="grow" style="margin:0">' + esc(tx(p.name) || '—') + '</h1>' + syncChip() + '</div>' +
      (tx(p.tag) ? '<div class="tag" style="font-size:13px;color:#667085;margin-top:2px">' + esc(tx(p.tag)) + '</div>' : '') +
      '<div class="tiny">' + esc(t('updated')) + ' ' + dspan(p.updated) + '</div>' +
      (siblingsOf(p).length > 1 ? '<div class="tiny" style="margin:6px 0 2px">' + esc(t('orderLabel')) + ' ' +
        '<button class="link" data-move="up" style="font-size:13px;padding:0">↑ ' + esc(t('moveUp')) + '</button>' +
        ' · <button class="link" data-move="down" style="font-size:13px;padding:0">↓ ' + esc(t('moveDown')) + '</button></div>' : '') +
      sec('status', st ? '<p>' + esc(st).replace(/\n/g,'<br>') + '</p>' : '') +
      sec('decisions', decisions ? '<ul class="clean">' + decisions + '</ul>' : '') +
      sec('links', links ? '<ul class="clean">' + links + '</ul>' : '') +
      (kidsHtml ? sec('subProjects', '<ul class="clean">' + kidsHtml + '</ul>') : '') +
      sec('waiting', waiting ? '<ul class="clean">' + waiting + '</ul>' : '') +
      sec('nextStep', nx ? '<p>' + esc(nx).replace(/\n/g,'<br>') + '</p>' : '') +
      sec('files', files ? '<ul class="clean">' + files + '</ul>' : '') +
      '<input type="file" id="fileInput" style="display:none" accept=".pdf,.xlsx,.xls,.docx,.doc,.csv,.png,.jpg,.jpeg,.webp,.txt">' +
      '<button class="ghost" id="addFile" style="width:100%;margin-top:8px">' + esc(t('addFile')) + '</button>' +
      '<div class="tiny" style="margin-top:6px">' + esc(t('fileEnc')) + '</div>' +
    '</div>' +
    '<button class="ghost" id="edit" style="width:100%">' + esc(t('edit')) + '</button>';

  document.getElementById('edit').onclick = function(){
    S.draft = JSON.parse(JSON.stringify(p));
    S.route = { name:'edit', id: p.id };
    render();
  };

  var input = document.getElementById('fileInput');
  document.getElementById('addFile').onclick = function(){ input.click(); };
  input.onchange = async function(){
    var f = input.files && input.files[0];
    if(!f) return;
    if(f.size > FILE_MAX){ alert(t('fileTooBig')); input.value = ''; return; }
    var btn = document.getElementById('addFile');
    if(btn){ btn.disabled = true; btn.textContent = t('uploading'); }
    try {
      await addFileToProject(p.id, f);
      render();
      toast(t('uploaded'));
    } catch(e){
      if(btn){ btn.disabled = false; btn.textContent = t('addFile'); }
      toast(String(e.message) === 'too-big' ? t('fileTooBig') : t('fileFailed'));
    }
  };

  var opens = document.querySelectorAll('[data-open-file]');
  for(var i = 0; i < opens.length; i++){
    opens[i].onclick = async function(){
      var id = this.getAttribute('data-open-file');
      var entry = (p.files || []).filter(function(x){ return x.id === id; })[0];
      if(!entry) return;
      this.disabled = true;
      try { await openProjectFile(entry); }
      catch(e){ toast(t('fileFailed')); }
      this.disabled = false;
    };
  }
  var mv = document.querySelectorAll('[data-move]');
  for(var mi = 0; mi < mv.length; mi++){
    mv[mi].onclick = function(){ moveProject(p.id, this.getAttribute('data-move')); };
  }
  var gos = document.querySelectorAll('[data-goto]');
  for(var g = 0; g < gos.length; g++){
    gos[g].onclick = function(){
      var target = this.getAttribute('data-goto');
      if(!findProject(target)) return;
      S.route = { name:'project', id: target };
      render();
    };
  }
  var dels = document.querySelectorAll('[data-del-file]');
  for(var k = 0; k < dels.length; k++){
    dels[k].onclick = async function(){
      if(!confirm(t('delFileQ'))) return;
      var id = this.getAttribute('data-del-file');
      try { await removeProjectFile(p.id, id); render(); toast(t('saved')); }
      catch(e){ toast(String(e.message)); render(); }
    };
  }
}

/* ---------------- edit ---------------- */
function biInputs(path, val, labelKey, multi){
  var v = bi(val);
  function one(suffix, dir, text){
    var attr = ' data-f="' + path + '.' + suffix + '" dir="' + dir + '"';
    if(multi) return '<textarea' + attr + '>' + esc(text) + '</textarea>';
    return '<input type="text"' + attr + ' value="' + esc(text) + '">';
  }
  return '<label>' + esc(t(labelKey)) + ' — ' + esc(t('arText')) + '</label>' + one('ar','rtl',v.ar) +
    '<label class="small">' + esc(t('enText')) + '</label>' + one('en','ltr',v.en);
}

function isDescendant(candidateId, ofId){
  var cur = findProject(candidateId);
  var guard = 0;
  while(cur && cur.parent && guard++ < 200){
    if(cur.parent === ofId) return true;
    cur = findProject(cur.parent);
  }
  return false;
}

function parentPicker(d){
  var ps = (S.content && S.content.projects) || [];
  var opts = '<option value="">' + esc(t('noParent')) + '</option>';
  for(var i = 0; i < ps.length; i++){
    var p = ps[i];
    if(p.id === d.id) continue;
    if(d.id && isDescendant(p.id, d.id)) continue;
    opts += '<option value="' + esc(p.id) + '"' + (d.parent === p.id ? ' selected' : '') + '>' + esc(tx(p.name) || '—') + '</option>';
  }
  return '<label for="parentSel">' + esc(t('parentProject')) + '</label>' +
    '<select id="parentSel" dir="rtl">' + opts + '</select>';
}

function viewEdit(id){
  var d = S.draft || (id ? JSON.parse(JSON.stringify(findProject(id))) : newProject());
  S.draft = d;
  var out = '<div class="card">' +
    '<h1 style="margin-bottom:10px">' + esc(id ? t('edit') : t('newProject')) + '</h1>' +
    biInputs('name', d.name, 'name') +
    biInputs('tag', d.tag, 'tagField') +
    parentPicker(d) +
    '<h3>' + esc(t('status')) + '</h3>' + biInputs('status', d.status, 'status', true) +
    '<h3>' + esc(t('decisions')) + '</h3><div id="dec"></div>' +
    '<button class="link" id="addDec">' + esc(t('addItem')) + '</button>' +
    '<h3>' + esc(t('links')) + '</h3><div id="lnk"></div>' +
    '<button class="link" id="addLnk">' + esc(t('addItem')) + '</button>' +
    '<h3>' + esc(t('waiting')) + '</h3><div id="wat"></div>' +
    '<button class="link" id="addWat">' + esc(t('addItem')) + '</button>' +
    '<h3>' + esc(t('nextStep')) + '</h3>' + biInputs('next', d.next, 'nextStep', true) +
    (S.err ? '<div class="err">' + esc(S.err) + '</div>' : '') +
    '<button class="primary" id="save">' + esc(t('save')) + '</button>' +
    '<button class="ghost" id="cancel" style="width:100%;margin-top:8px">' + esc(t('cancel')) + '</button>' +
    (id ? '<div style="margin-top:16px"><button class="danger" id="del">' + esc(t('del')) + '</button></div>' : '') +
  '</div>';
  $app.innerHTML = out;
  renderLists();

  document.getElementById('addDec').onclick = function(){ collect(); S.draft.decisions.push({ar:'',en:''}); render(); };
  document.getElementById('addLnk').onclick = function(){ collect(); S.draft.links.push({label:{ar:'',en:''},url:''}); render(); };
  document.getElementById('addWat').onclick = function(){ collect(); S.draft.waiting.push({what:{ar:'',en:''},who:{ar:'',en:''}}); render(); };
  document.getElementById('save').onclick = doSaveProject;
  document.getElementById('cancel').onclick = function(){
    S.route = id ? { name:'project', id:id } : { name:'list' };
    render();
  };
  var del = document.getElementById('del');
  if(del) del.onclick = async function(){
    if(!confirm(t('delConfirm'))) return;
    var ps = S.content.projects.filter(function(x){ return x.id !== id; });
    S.content.projects = ps;
    S.dirty = true;
    S.route = { name:'list' };
    render();
    try { await saveContent(); } catch(e){ toast(String(e.message)); render(); }
  };
}

function renderLists(){
  var d = S.draft;
  var dec = document.getElementById('dec');
  dec.innerHTML = (d.decisions || []).map(function(x, i){
    return '<div class="item" data-i="' + i + '">' +
      '<div class="row" style="align-items:flex-start">' +
        '<textarea data-f="decisions.' + i + '.ar" dir="rtl" class="grow" style="min-height:52px" placeholder="' + esc(t('arText')) + '">' + esc(bi(x).ar) + '</textarea>' +
        '<button class="link" data-del="decisions.' + i + '">' + esc(t('remove')) + '</button></div>' +
      '<textarea data-f="decisions.' + i + '.en" dir="ltr" style="min-height:46px" placeholder="' + esc(t('enText')) + '">' + esc(bi(x).en) + '</textarea>' +
    '</div>';
  }).join('') || '<div class="section-empty">' + esc(t('empty')) + '</div>';

  var lnk = document.getElementById('lnk');
  lnk.innerHTML = (d.links || []).map(function(x, i){
    var l = x.label || {};
    return '<div class="item">' +
      '<div class="row"><input type="text" data-f="links.' + i + '.label.ar" dir="rtl" value="' + esc(bi(l).ar) + '" class="grow" placeholder="' + esc(t('label')) + '">' +
      '<button class="link" data-del="links.' + i + '">' + esc(t('remove')) + '</button></div>' +
      '<input type="text" data-f="links.' + i + '.label.en" dir="ltr" value="' + esc(bi(l).en) + '" placeholder="' + esc(t('enText')) + '">' +
      '<input type="text" data-f="links.' + i + '.url" dir="ltr" value="' + esc(x.url || '') + '" placeholder="https://" style="margin-top:6px">' +
    '</div>';
  }).join('') || '<div class="section-empty">' + esc(t('empty')) + '</div>';

  var wat = document.getElementById('wat');
  wat.innerHTML = (d.waiting || []).map(function(x, i){
    var w = x.what || {}, o = x.who || {};
    return '<div class="item">' +
      '<div class="row" style="align-items:flex-start">' +
        '<textarea data-f="waiting.' + i + '.what.ar" dir="rtl" class="grow" style="min-height:52px" placeholder="' + esc(t('what')) + '">' + esc(bi(w).ar) + '</textarea>' +
        '<button class="link" data-del="waiting.' + i + '">' + esc(t('remove')) + '</button></div>' +
      '<textarea data-f="waiting.' + i + '.what.en" dir="ltr" style="min-height:46px" placeholder="' + esc(t('enText')) + '">' + esc(bi(w).en) + '</textarea>' +
      '<input type="text" data-f="waiting.' + i + '.who.ar" dir="rtl" value="' + esc(bi(o).ar) + '" placeholder="' + esc(t('who')) + '" style="margin-top:6px">' +
      '<input type="text" data-f="waiting.' + i + '.who.en" dir="ltr" value="' + esc(bi(o).en) + '" placeholder="' + esc(t('enText')) + '">' +
    '</div>';
  }).join('') || '<div class="section-empty">' + esc(t('empty')) + '</div>';

  var dels = document.querySelectorAll('[data-del]');
  for(var i=0;i<dels.length;i++){
    dels[i].onclick = function(){
      var path = this.getAttribute('data-del').split('.');
      var idx = parseInt(path[1], 10);
      collect();
      S.draft[path[0]].splice(idx, 1);
      render();
    };
  }
}

function collect(){
  var d = S.draft;
  var nodes = document.querySelectorAll('[data-f]');
  for(var i=0;i<nodes.length;i++){
    var path = nodes[i].getAttribute('data-f').split('.');
    var val = nodes[i].value;
    if(path.length === 2){
      if(!d[path[0]]) d[path[0]] = { ar:'', en:'' };
      if(typeof d[path[0]] === 'string') d[path[0]] = { ar: d[path[0]], en:'' };
      d[path[0]][path[1]] = val;
    } else if(path.length === 3){
      var i2 = parseInt(path[1], 10);
      if(!d[path[0]][i2]) d[path[0]][i2] = {};
      if(typeof d[path[0]][i2] === 'string') d[path[0]][i2] = { ar: d[path[0]][i2], en:'' };
      d[path[0]][i2][path[2]] = val;
    } else if(path.length === 4){
      var i3 = parseInt(path[1], 10);
      var obj = d[path[0]][i3];
      if(!obj[path[2]]) obj[path[2]] = { ar:'', en:'' };
      obj[path[2]][path[3]] = val;
    }
  }
  return d;
}

async function doSaveProject(){
  collect();
  var d = S.draft;
  var sel = document.getElementById('parentSel');
  if(sel) d.parent = sel.value || '';
  if(!(d.name && (d.name.ar || d.name.en))){ S.err = t('name'); render(); return; }
  if(d.parent && (d.parent === d.id || isDescendant(d.parent, d.id))){ S.err = t('parentCycle'); render(); return; }
  d.updated = new Date().toISOString();
  var exists = false;
  for(var i=0;i<S.content.projects.length;i++){
    if(S.content.projects[i].id === d.id){ S.content.projects[i] = d; exists = true; }
  }
  if(!exists) S.content.projects.push(d);
  S.dirty = true;
  var btn = document.getElementById('save');
  if(btn){ btn.disabled = true; btn.textContent = t('saving'); }
  S.route = { name:'project', id:d.id };
  try {
    await saveContent();
    S.dirty = false;
    render();
    toast(t('saved'));
  } catch(e){
    render();
    toast(String(e.message));
  }
}

/* ---------------- settings ---------------- */
function viewSettings(){
  var ps = (S.content && S.content.projects) || [];
  $app.innerHTML =
    '<div class="card">' +
      '<h1 style="margin-bottom:10px">' + esc(t('settings')) + '</h1>' +
      '<div class="row"><span class="grow">' + esc(t('projects')) + '</span><b>' + ps.length + '</b></div>' +
      '<div class="row"><span class="grow">' + esc(t('updated')) + '</span><b>' + dspan(S.content && S.content.updated) + '</b></div>' +
      '<div class="row"><span class="grow">' + esc(t('privacy')) + '</span>' + syncChip() + '</div>' +
    '</div>' +

    '<div class="card">' +
      '<h2>' + esc(t('changePass')) + '</h2>' +
      '<label for="np1">' + esc(t('newPass')) + '</label>' +
      '<input id="np1" type="password" dir="ltr">' +
      '<label for="np2">' + esc(t('newPass2')) + '</label>' +
      '<input id="np2" type="password" dir="ltr">' +
      (S.err ? '<div class="err">' + esc(S.err) + '</div>' : '') +
      '<button class="ghost" id="chg" style="width:100%;margin-top:8px">' + esc(t('changePass')) + '</button>' +
    '</div>' +

    '<div class="card">' +
      '<h2>' + esc(t('syncToken')) + '</h2>' +
      '<div class="muted small">' + esc(t('tokenHelp')) + '</div>' +
      '<label for="nt">' + esc(t('changeTok')) + '</label>' +
      '<textarea id="nt" dir="ltr" style="min-height:60px" spellcheck="false"></textarea>' +
      '<button class="ghost" id="cht" style="width:100%;margin-top:8px">' + esc(t('changeTok')) + '</button>' +
    '</div>' +

    '<div class="card">' +
      '<h2>' + esc(t('exportJ')) + '</h2>' +
      '<button class="ghost" id="exp" style="width:100%">' + esc(t('exportJ')) + '</button>' +
      '<label style="margin-top:14px">' + esc(t('importJ')) + '</label>' +
      '<input type="file" id="imp" accept=".json,application/json" style="padding:8px;border:1px dashed #cfd6e0;border-radius:8px">' +
    '</div>' +

    '<div class="card">' +
      '<div class="note">' + esc(t('agentNote')) + '</div>' +
      '<button class="danger" id="forget" style="width:100%">' + esc(t('forget')) + '</button>' +
    '</div>';

  document.getElementById('chg').onclick = async function(){
    var a = document.getElementById('np1').value || '';
    var b = document.getElementById('np2').value || '';
    if(a.length < 6){ S.err = t('passShort'); render(); return; }
    if(a !== b){ S.err = t('passDiff'); render(); return; }
    S.err = null;
    this.disabled = true;
    try { await changePasscode(a); toast(t('saved')); render(); }
    catch(e){ this.disabled = false; toast(String(e.message)); }
  };

  document.getElementById('cht').onclick = async function(){
    var nt = (document.getElementById('nt').value || '').trim();
    if(!nt) return;
    this.disabled = true;
    try {
      S.token = nt;
      var a = authLoad() || { v:1 };
      a.v = 1;
      a.salt = S.vault.wrapU.salt;          /* keep the device copy on the vault's own salt */
      a.iter = S.vault.iter || ITER;
      a.tok = await aesEnc(S.kek, enc(nt));
      authSave(a);
      await loadFromServer(S.kek);
      toast(t('saved'));
      render();
    } catch(e){ this.disabled = false; toast(String(e.message)); }
  };

  document.getElementById('exp').onclick = function(){
    var data = JSON.stringify(S.content, null, 2);
    var blob = new Blob([data], { type:'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'datavault-' + fmtDate(new Date().toISOString()) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
  };

  document.getElementById('imp').onchange = async function(){
    var f = this.files && this.files[0];
    if(!f) return;
    try {
      var txt = await f.text();
      var j = JSON.parse(txt);
      if(!j || !j.projects) throw new Error(t('badKeyFile'));
      S.content = j;
      S.dirty = true;
      await saveContent();
      S.dirty = false;
      S.route = { name:'list' };
      render();
      toast(t('saved'));
    } catch(e){ toast(String(e.message)); }
  };

  document.getElementById('forget').onclick = function(){
    if(!confirm(t('forgetQ'))) return;
    authClear(); cachePut(''); lsDel(LS.cache); lsDel(LS.pending);
    S.token = null; S.kek = null; S.dek = null; S.content = null; S.sha = null;
    S.route = { name:'setup' };
    render();
  };
}

/* ---------------- boot ---------------- */
function lockNow(){
  S.dek = null; S.kek = null; S.token = null; S.content = null;
  S.draft = null; S.err = null; S.pcKeep = null;
  S.route = { name:'lock' };
  render();
}

async function boot(){
  $app = document.getElementById('app');
  loadLang();
  var lb = document.getElementById('btnLang');
  lb.onclick = function(){
    setLang(S.lang === 'en' ? 'ar' : 'en');
    render();
  };
  document.getElementById('btnLock').onclick = function(){
    if(S.content) lockNow();
  };
  document.getElementById('btnHome').onclick = function(){
    S.route = { name:'list' };
    render();
  };
  document.addEventListener('visibilitychange', function(){
    if(document.visibilityState === 'hidden'){ S.lastActive = Date.now(); }
    else if(S.content && Date.now() - S.lastActive > 5*60*1000){ lockNow(); }
  });

  if(authLoad()){ S.route = { name:'lock' }; render(); return; }
  /* no device credentials: is there a vault on the server that already has a passcode? */
  S.route = { name:'setup' };
  render();
}

document.addEventListener('DOMContentLoaded', boot);
