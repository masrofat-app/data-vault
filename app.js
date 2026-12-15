'use strict';
/* ============================================================
   Data Vault — core: crypto, device storage, GitHub sync, i18n
   The page carries no secret. The vault file is ciphertext.
   ============================================================ */

var REPO = 'masrofat-app/data-vault';
var FILE = 'vault.json';
var API  = 'https://api.github.com/repos/' + REPO + '/contents/' + FILE;
var ITER = 310000;

/* Agent public key (RSA-OAEP SHA-256). The private half lives in the
   user's Instinct vault; it lets the agent unwrap the content key. */
var AGENT_PUB_JWK = null; /* filled by build */

var LS = {
  auth:    'dv.auth.v1',
  lang:    'dv.lang',
  cache:   'dv.cache.v1',
  pending: 'dv.pending.v1'
};

/* ---------- state ---------- */
var S = {
  lang: 'ar',
  token: null,
  kek: null,
  dek: null,
  sha: null,
  vault: null,        /* parsed vault.json as fetched */
  content: null,      /* decrypted {v,projects,updated} */
  offline: false,
  dirty: false,
  busy: false,
  err: null,
  route: { name: 'list' },
  lastActive: Date.now()
};

/* ---------- i18n ---------- */
var STR = {
  app:        { ar: 'الداتا فولت', en: 'Data Vault' },
  tagline:    { ar: 'كل مشروع وحالته في مكان واحد', en: 'Every project and where it stands' },
  open:       { ar: 'فتح', en: 'Open' },
  lock:       { ar: 'اقفل', en: 'Lock' },
  lockTitle:  { ar: 'ادخل كلمة السر', en: 'Enter your passcode' },
  passcode:   { ar: 'كلمة السر', en: 'Passcode' },
  wrongPass:  { ar: 'كلمة السر غلط', en: 'Wrong passcode' },
  tooMany:    { ar: 'محاولات كتير. استنى شوية وجرب تاني.', en: 'Too many tries. Wait a moment and try again.' },
  projects:   { ar: 'المشاريع', en: 'Projects' },
  newProject: { ar: 'مشروع جديد', en: 'New project' },
  noProjects: { ar: 'مفيش مشاريع لسه. اضغط «مشروع جديد» وابدأ.', en: 'No projects yet. Tap "New project" to start.' },
  search:     { ar: 'دوّر على مشروع', en: 'Search projects' },
  status:     { ar: 'الحالة الحالية', en: 'Current status' },
  decisions:  { ar: 'قرارات اتاخدت', en: 'Decisions taken' },
  links:      { ar: 'لينكات وملفات', en: 'Links and files' },
  waiting:    { ar: 'مستني إيه، ومن مين', en: 'Waiting on, and on whom' },
  nextStep:   { ar: 'الخطوة الجاية', en: 'Next step' },
  edit:       { ar: 'تعديل', en: 'Edit' },
  save:       { ar: 'حفظ', en: 'Save' },
  saving:     { ar: 'بتحفظ...', en: 'Saving...' },
  saved:      { ar: 'اتحفظ', en: 'Saved' },
  cancel:     { ar: 'إلغاء', en: 'Cancel' },
  del:        { ar: 'حذف المشروع', en: 'Delete project' },
  delConfirm: { ar: 'تحذف المشروع ده؟ مش هينفع نرجّعه.', en: 'Delete this project? This cannot be undone.' },
  name:       { ar: 'اسم المشروع', en: 'Project name' },
  nameEn:     { ar: 'الاسم بالإنجليزي (اختياري)', en: 'Name in English (optional)' },
  tagField:   { ar: 'وصف قصير بيظهر تحت الاسم', en: 'Short descriptor under the name' },
  parentProject: { ar: 'المشروع الأب', en: 'Parent project' },
  noParent:   { ar: 'مفيش — مشروع رئيسي', en: 'None — top level project' },
  parentCycle:{ ar: 'مينفعش المشروع يكون تابع لنفسه أو لمشروع تحته.', en: 'A project cannot sit under itself or under one of its own sub-projects.' },
  subOf:      { ar: 'تحت', en: 'Under' },
  subProjects:{ ar: 'مشاريع فرعية', en: 'Sub-projects' },
  orderLabel: { ar: 'الترتيب:', en: 'Order:' },
  moveUp:     { ar: 'فوق', en: 'Up' },
  moveDown:   { ar: 'تحت', en: 'Down' },
  arText:     { ar: 'بالعربي', en: 'In Arabic' },
  enText:     { ar: 'بالإنجليزي (اختياري)', en: 'In English (optional)' },
  addItem:    { ar: '+ ضيف سطر', en: '+ Add a line' },
  remove:     { ar: 'شيل', en: 'Remove' },
  what:       { ar: 'مستني إيه', en: 'Waiting for' },
  who:        { ar: 'من مين', en: 'From whom' },
  label:      { ar: 'الوصف', en: 'Label' },
  url:        { ar: 'اللينك', en: 'Link' },
  settings:   { ar: 'الإعدادات', en: 'Settings' },
  changePass: { ar: 'تغيير كلمة السر', en: 'Change passcode' },
  newPass:    { ar: 'كلمة السر الجديدة', en: 'New passcode' },
  newPass2:   { ar: 'اكتبها تاني', en: 'Type it again' },
  syncToken:  { ar: 'مفتاح المزامنة', en: 'Sync key' },
  changeTok:  { ar: 'تغيير مفتاح المزامنة', en: 'Change the sync key' },
  exportJ:    { ar: 'تصدير نسخة (JSON)', en: 'Export a copy (JSON)' },
  importJ:    { ar: 'استيراد نسخة', en: 'Import a copy' },
  forget:     { ar: 'امسح الجهاز ده', en: 'Forget this device' },
  forgetQ:    { ar: 'هتمسح كلمة السر والمفتاح من الجهاز ده. البيانات على السيرفر مش هتتمسح.', en: 'This removes the passcode and key from this device. The data on the server is not touched.' },
  privacy:    { ar: 'الخصوصية', en: 'Privacy' },
  synced:     { ar: 'متزامن', en: 'Synced' },
  unsynced:   { ar: 'فيه تعديلات مش متزامنة', en: 'Changes not synced' },
  offlineMsg: { ar: 'مفيش نت. بتقرا آخر نسخة محفوظة على الجهاز.', en: 'No connection. Reading the last copy on this device.' },
  retry:      { ar: 'حاول تزامن تاني', en: 'Sync again' },
  updated:    { ar: 'آخر تحديث', en: 'Updated' },
  empty:      { ar: 'مفيش حاجة متسجلة', en: 'Nothing recorded' },
  setupTitle: { ar: 'أول مرة تفتح الداتا فولت', en: 'First time in Data Vault' },
  setupIntro: { ar: 'هتختار كلمة سر بتفتح بيها الداتا فولت على الجهاز ده، وهتلزق مفتاح المزامنة اللي جالك في اللينك. مفيش حاجة بتتبعت لغيرك.', en: 'You pick a passcode that opens Data Vault on this device, then paste the sync key from your link. Nothing is sent to anyone else.' },
  tokenHelp:  { ar: 'المفتاح ده بيخلي التطبيق يحفظ تعديلاتك في المخزن الخاص بيك. بيتحفظ مشفّر على الجهاز ده بس.', en: 'The key lets the app save your edits to your private store. It is kept encrypted on this device only.' },
  passRule:   { ar: '٦ حروف أو أرقام على الأقل', en: 'At least 6 characters' },
  passShort:  { ar: 'كلمة السر قصيرة', en: 'Passcode too short' },
  passDiff:   { ar: 'الكلمتين مش زي بعض', en: 'The two passcodes differ' },
  tokBad:     { ar: 'المفتاح مش مقبول. راجع إنك نسخته كله.', en: 'That key was not accepted. Check that you copied all of it.' },
  startEmpty: { ar: 'ابدأ فاضي', en: 'Start empty' },
  needTok:    { ar: 'محتاج مفتاح المزامنة', en: 'Sync key needed' },
  restoreTitle:{ ar: 'استعادة على الجهاز ده', en: 'Restore on this device' },
  restoreIntro:{ ar: 'الملف موجود على السيرفر. ادخل كلمة السر اللي اخترتها قبل كده، وبعدها مفتاح المزامنة.', en: 'The file is on the server. Enter the passcode you chose before, then the sync key.' },
  badKeyFile: { ar: 'الملف مش مقروء', en: 'That file could not be read' },
  conflict:   { ar: 'فيه نسخة أحدث على السيرفر. نسختك على الجهاز لسه موجودة.', en: 'A newer copy is on the server. Your local copy is still here.' },
  useMine:    { ar: 'خلّي نسختي تكسب', en: 'Keep mine' },
  useTheirs:  { ar: 'استخدم نسخة السيرفر', en: 'Use the server copy' },
  agentNote:  { ar: 'المحتوى مشفّر بمفتاح مشتق من كلمة السر. اللي بيفتح اللينك بيشوف صفحة فاضية.', en: 'The content is encrypted with a key derived from your passcode. Anyone opening the link sees an empty page.' },
  resetDevice: { ar: 'إعادة الضبط على الجهاز ده', en: 'Reset this device' },
  resetQ:     { ar: 'هيمسح كلمة السر والمفتاح المتخزنين على الجهاز ده بس. المشاريع اللي على السيرفر مش هتتمسح، وهتفتحها تاني بمفتاح المزامنة.', en: 'This clears the passcode and key stored on this device only. The projects on the server are not touched; you open them again with the sync key.' },
  openFromServer: { ar: 'افتح من السيرفر', en: 'Open from the server' },
  files:      { ar: 'ملفات', en: 'Files' },
  addFile:    { ar: '+ إضافة ملف', en: '+ Add a file' },
  noFiles:    { ar: 'مفيش ملفات على المشروع ده', en: 'No files on this project' },
  delFileQ:   { ar: 'تحذف الملف ده؟', en: 'Delete this file?' },
  uploading:  { ar: 'بيرفع...', en: 'Uploading...' },
  uploaded:   { ar: 'الملف اترفع', en: 'File uploaded' },
  fileTooBig: { ar: 'الملف أكبر من الحد. أقصى حجم للملف 4 ميجا.', en: 'That file is over the limit. The limit is 4 MB per file.' },
  fileFailed: { ar: 'الرفع ماقدرش يكمل. جرّب تاني.', en: 'The upload did not finish. Try again.' },
  fileOpen:   { ar: 'افتح', en: 'Open' },
  fileEnc:    { ar: 'الملفات مشفّرة على السيرفر، وبتتفتح على الجهاز بمفتاح الفولت.', en: 'Files are encrypted on the server and open on this device with the vault key.' }
};

function t(k){ var o = STR[k]; return o ? (o[S.lang] || o.ar) : k; }

/* bilingual content value */
function tx(v){
  if(v == null) return '';
  if(typeof v === 'string') return v;
  return (S.lang === 'en' ? (v.en || v.ar || '') : (v.ar || v.en || ''));
}
function bi(v){ /* normalise a value coming from inputs */
  if(!v) return { ar:'', en:'' };
  if(typeof v === 'string') return { ar:v, en:'' };
  return { ar: v.ar || '', en: v.en || '' };
}

/* ---------- bytes ---------- */
function b64(buf){
  var b = new Uint8Array(buf), s = '';
  for(var i=0;i<b.length;i++) s += String.fromCharCode(b[i]);
  return btoa(s);
}
function unb64(str){
  var s = atob(str), b = new Uint8Array(s.length);
  for(var i=0;i<s.length;i++) b[i] = s.charCodeAt(i);
  return b;
}
function enc(str){ return new TextEncoder().encode(str); }
function dec(buf){ return new TextDecoder().decode(buf); }
function rnd(n){ return crypto.getRandomValues(new Uint8Array(n)); }

var subtle = crypto.subtle;

/* ---------- key derivation ---------- */
async function deriveKEK(pass, saltB64, iter){
  var base = await subtle.importKey('raw', enc(pass), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name:'PBKDF2', salt: unb64(saltB64), iterations: iter || ITER, hash:'SHA-256' },
    base, { name:'AES-GCM', length:256 }, false, ['encrypt','decrypt']);
}

/* token -> AES key (HKDF). Used only for the one-time bootstrap wrap. */
async function deriveTokenKey(token){
  var base = await subtle.importKey('raw', enc(token), 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey(
    { name:'HKDF', hash:'SHA-256', salt: new Uint8Array(0), info: enc('datavault-bootstrap') },
    base, { name:'AES-GCM', length:256 }, false, ['encrypt','decrypt']);
}

async function aesEnc(key, bytes){
  var iv = rnd(12);
  var ct = await subtle.encrypt({ name:'AES-GCM', iv: iv }, key, bytes);
  return { iv: b64(iv), ct: b64(ct) };
}
async function aesDec(key, ivB64, ctB64){
  return subtle.decrypt({ name:'AES-GCM', iv: unb64(ivB64) }, key, unb64(ctB64));
}

async function ecdhWrap(dekRaw){
  var eph = await subtle.generateKey({ name:'ECDH', namedCurve:'P-256' }, true, ['deriveKey']);
  var pub = await subtle.importKey('jwk', AGENT_PUB_JWK, { name:'ECDH', namedCurve:'P-256' }, false, []);
  var k = await subtle.deriveKey({ name:'ECDH', public: pub }, eph.privateKey,
    { name:'AES-GCM', length:256 }, false, ['encrypt']);
  var iv = rnd(12);
  var ct = await subtle.encrypt({ name:'AES-GCM', iv: iv }, k, dekRaw);
  var epk = await subtle.exportKey('jwk', eph.publicKey);
  delete epk.key_ops; delete epk.ext;
  return { epk: epk, iv: b64(iv), ct: b64(ct) };
}

function newDEK(){ return rnd(32); }

/* ---------- device storage ---------- */
function lsGet(k){ try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch(e){ return null; } }
function lsSet(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }
function lsDel(k){ try { localStorage.removeItem(k); } catch(e){} }

function authLoad(){ return lsGet(LS.auth); }
function authSave(a){ lsSet(LS.auth, a); }
function authClear(){ lsDel(LS.auth); }

/* ---------- vault file ---------- */
async function fetchVault(){
  var bust = '?t=' + Date.now();
  /* with a sync key we read through the contents API: it is always fresh and it
     hands us the sha we need to write. The same-origin public file is the fallback
     for a device with no key (and for a network that only reaches the page host). */
  if(S.token){
    try {
      var r = await fetch(API + bust, {
        headers: { 'Authorization': 'Bearer ' + S.token, 'Accept': 'application/vnd.github+json' },
        cache: 'no-store'
      });
      if(r.status === 404) return { missing: true };
      if(r.ok){
        var j = await r.json();
        var t2 = dec(unb64(j.content.replace(/\n/g, '')));
        return { text: t2, sha: j.sha, vault: JSON.parse(t2) };
      }
    } catch(e){}
  }
  try {
    var rr = await fetch(FILE + bust, { cache: 'no-store' });
    if(rr.ok){
      var txt = await rr.text();
      var vv = JSON.parse(txt);
      if(vv && vv.data) return { text: txt, sha: null, vault: vv };
    }
  } catch(e){}
  throw new Error('offline');
}

async function apiSha(){
  if(!S.token) return null;
  try {
    var r = await fetch(API + '?t=' + Date.now(), {
      headers: { 'Authorization': 'Bearer ' + S.token, 'Accept': 'application/vnd.github+json' },
      cache: 'no-store'
    });
    if(r.ok){ var j = await r.json(); return j.sha || null; }
  } catch(e){}
  return null;
}

async function putVault(text, sha, message){
  var body = { message: message || 'vault update', content: b64(enc(text)), branch: 'main' };
  if(sha) body.sha = sha;
  var r = await fetch(API, {
    method: 'PUT',
    headers: {
      'Authorization': 'Bearer ' + S.token,
      'Accept': 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  if(r.status === 409) throw new Error('conflict');
  if(!r.ok){
    var msg = 'HTTP ' + r.status;
    try { var j = await r.json(); if(j && j.message) msg = j.message; } catch(e){}
    throw new Error(msg);
  }
  var j = await r.json();
  return j.content && j.content.sha;
}

/* ---------- content ---------- */
async function encryptContent(){
  S.content.updated = new Date().toISOString();
  var p = await aesEnc(S.dek, enc(JSON.stringify(S.content)));
  S.vault.data = p;
  S.vault.updated = S.content.updated;
  return JSON.stringify(S.vault);
}

function cachePut(text){
  try { localStorage.setItem(LS.cache, text); } catch(e){}
}
function cacheGet(){ try { return localStorage.getItem(LS.cache); } catch(e){ return null; } }

async function decryptContent(vault, kek){
  var dekRaw;
  if(vault.wrapU){
    try {
      dekRaw = await aesDec(kek, vault.wrapU.iv, vault.wrapU.ct);
    } catch(e){
      throw new Error('wrap-mismatch');
    }
  } else if(vault.wrapT){
    var tk = await deriveTokenKey(S.token);
    dekRaw = await aesDec(tk, vault.wrapT.iv, vault.wrapT.ct);
  } else {
    throw new Error('no key wrap');
  }
  S.dek = await subtle.importKey('raw', dekRaw, { name:'AES-GCM' }, false, ['encrypt','decrypt']);
  var plain = await aesDec(S.dek, vault.data.iv, vault.data.ct);
  S.content = JSON.parse(dec(plain));
  if(!S.content.projects) S.content.projects = [];
  return dekRaw;
}

/* ---------- session ---------- */
async function setupVault(pass, token, opts){
  opts = opts || {};
  S.token = token;
  var salt = b64(rnd(16));
  var kek = await deriveKEK(pass, salt);
  var vault, oldDEK = null;

  var got = null;
  try { got = await fetchVault(); } catch(e){
    if(!opts.offlineOk) throw e;
  }

  if(got && got.missing){
    vault = { v:1, alg:'AES-GCM', iter:ITER, data:null };
    S.content = { v:1, projects: [], updated: new Date().toISOString() };
  } else if(got && got.vault && got.vault.wrapT && !opts.empty){
    vault = got.vault;
    S.sha = got.sha;
    try {
      var tk = await deriveTokenKey(token);
      oldDEK = await aesDec(tk, vault.wrapT.iv, vault.wrapT.ct);
    } catch(e){
      if(!opts.allowEmpty) throw new Error('token-mismatch');
      oldDEK = null;
    }
    if(oldDEK){
      var oldKey = await subtle.importKey('raw', oldDEK, { name:'AES-GCM' }, false, ['decrypt']);
      S.content = JSON.parse(dec(await aesDec(oldKey, vault.data.iv, vault.data.ct)));
    } else {
      S.content = { v:1, projects: [], updated: new Date().toISOString() };
    }
  } else if(got && got.vault && got.vault.wrapU && !got.vault.wrapT){
    /* a real vault exists and the server holds no recovery key:
       never overwrite it from the setup screen */
    throw new Error('exists');
  } else {
    /* start empty */
    vault = { v:1, alg:'AES-GCM', iter:ITER, data:null };
    if(got && got.sha) S.sha = got.sha;
    S.content = { v:1, projects: [], updated: new Date().toISOString() };
  }

  /* rotate the content key: the bootstrap wrap must stop working */
  var dekRaw = newDEK();
  S.dek = await subtle.importKey('raw', dekRaw, { name:'AES-GCM' }, false, ['encrypt','decrypt']);
  vault.v = 1; vault.alg = 'AES-GCM'; vault.iter = ITER;
  vault.wrapU = Object.assign({ salt: salt }, await aesEnc(kek, dekRaw));
  vault.wrapA = await ecdhWrap(dekRaw);
  delete vault.wrapT;

  S.kek = kek;
  S.token = token;
  S.vault = vault;
  var text = await encryptContent();
  if(!S.sha) S.sha = await apiSha();
  var sha = await putVault(text, S.sha, 'vault: created');
  S.sha = sha;
  S.vault = JSON.parse(text);
  cachePut(text);
  authSave({ v:1, salt: salt, iter: ITER, tok: await aesEnc(kek, enc(token)) });
  return true;
}

/* unlock an existing device */
/* A passcode typed on an Arabic keyboard can carry Arabic-Indic digits (١٢٣)
   where the same keys give 1 2 3 on a Latin one. Try what was typed, then the
   folded and trimmed forms, so a passcode the vault accepts is never refused
   over how the keyboard spelled it. */
function passVariants(pass){
  var raw = String(pass == null ? '' : pass);
  var out = [];
  function add(v){ if(v && out.indexOf(v) < 0) out.push(v); }
  add(raw);
  add(raw.replace(/[\u0660-\u0669]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 1632 + 48); }));
  add(raw.replace(/[\u06F0-\u06F9]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 1776 + 48); }));
  add(raw.trim());
  return out;
}

/* Open the vault with a passcode.
   This device's stored copy is a shortcut, not the truth: the passcode that
   counts is the one that opens wrapU in vault.json. If the stored copy is stale
   (the passcode was changed or the vault was set up again in another browser, or
   a passcode change did not reach the server), the file still opens with the
   right passcode, so rebuild the device copy from it instead of reporting the
   passcode as wrong. */
async function unlockDevice(pass){
  var a = authLoad();
  if(!a) throw new Error('no auth');
  var variants = passVariants(pass);
  var deviceMismatch = null;
  for(var i=0;i<variants.length;i++){
    var kek;
    try { kek = await deriveKEK(variants[i], a.salt, a.iter); } catch(e){ continue; }
    var token = null;
    try { token = dec(await aesDec(kek, a.tok.iv, a.tok.ct)); } catch(e){ continue; }
    S.token = token;
    S.kek = kek;
    try {
      await loadFromServer(kek);
      return true;
    } catch(e){
      var m = String(e.message);
      if(m.indexOf('wrap-mismatch') < 0 && m.indexOf('no-wrap') < 0) throw e;  /* offline, missing: report as it is */
      deviceMismatch = e;
      break;
    }
  }
  try {
    return await unlockFromFile(variants);
  } catch(e){
    if(deviceMismatch && String(e.message) === 'wrong-pass') throw deviceMismatch;
    throw e;
  }
}

/* The passcode opens the vault file but this device's copy does not open it:
   open from the file and rebuild the device copy. */
async function unlockFromFile(variants){
  S.token = null;
  var got = null;
  try {
    got = await fetchVault();
  } catch(e){
    var c = cacheGet();
    if(c){
      try { var cv = JSON.parse(c); if(cv && cv.wrapU) got = { text: c, sha: S.sha, vault: cv }; } catch(e2){}
    }
    if(!got) throw new Error('offline');
  }
  if(!got || got.missing) throw new Error('vault missing');
  var v = got.vault;
  if(!v || !v.wrapU) throw new Error('no-wrap');
  var kek = null, dekRaw = null;
  for(var i=0;i<variants.length && !dekRaw;i++){
    try {
      var k = await deriveKEK(variants[i], v.wrapU.salt, v.iter || ITER);
      dekRaw = await aesDec(k, v.wrapU.iv, v.wrapU.ct);
      kek = k;
    } catch(e){}
  }
  if(!dekRaw) throw new Error('wrong-pass');
  S.kek = kek;
  S.vault = v;
  S.sha = got.sha || S.sha;
  S.dek = await subtle.importKey('raw', dekRaw, { name:'AES-GCM' }, false, ['encrypt','decrypt']);
  S.content = JSON.parse(dec(await aesDec(S.dek, v.data.iv, v.data.ct)));
  if(!S.content.projects) S.content.projects = [];
  cachePut(got.text);
  /* rebuild this device's copy so the next unlock is a straight one */
  var a = authLoad(), token = null;
  if(a && a.tok){
    for(var j=0;j<variants.length && !token;j++){
      try {
        var ak = await deriveKEK(variants[j], a.salt, a.iter);
        token = dec(await aesDec(ak, a.tok.iv, a.tok.ct));
      } catch(e){}
    }
  }
  if(token){
    S.token = token;
    authSave({ v:1, salt: v.wrapU.salt, iter: v.iter || ITER, tok: await aesEnc(kek, enc(token)) });
    S.authRepaired = true;
  } else {
    S.needsToken = true;   /* opened, but saving needs the sync key typed again */
  }
  return true;
}

async function loadFromServer(kek){
  var got;
  try {
    got = await fetchVault();
    S.offline = false;
  } catch(e){
    var c = cacheGet();
    if(!c) throw e;
    S.offline = true;
    got = { text: c, sha: S.sha, vault: JSON.parse(c) };
  }
  if(got.missing) throw new Error('vault missing');
  /* a host cache can serve an older copy than this device already has: never go
     backwards over what is stored here */
  try {
    var c = cacheGet();
    if(c){
      var cv = JSON.parse(c);
      if(cv && cv.updated && got.vault.updated && String(cv.updated) > String(got.vault.updated)){
        got = { text: c, sha: got.sha, vault: cv };
      }
    }
  } catch(e){}
  S.sha = got.sha || S.sha;
  S.vault = got.vault;
  cachePut(got.text);
  await decryptContent(got.vault, kek || S.kek);
  return true;
}

/* restore on a new device: passcode + sync key, key wrap carries its own salt */
async function restoreDevice(pass, token){
  S.token = token;
  var got = await fetchVault();
  if(got.missing) throw new Error('vault missing');
  var v = got.vault;
  if(!v.wrapU) throw new Error('no-wrap');
  var variants = passVariants(pass);
  var kek = null;
  for(var i=0;i<variants.length && !kek;i++){
    try {
      var k = await deriveKEK(variants[i], v.wrapU.salt, v.iter || ITER);
      await aesDec(k, v.wrapU.iv, v.wrapU.ct);
      kek = k;
    } catch(e){}
  }
  if(!kek) throw new Error('wrong-pass');
  await decryptContent(v, kek);
  S.kek = kek; S.sha = got.sha; S.vault = v;
  cachePut(got.text);
  authSave({ v:1, salt: v.wrapU.salt, iter: v.iter || ITER, tok: await aesEnc(kek, enc(token)) });
  return true;
}

async function changePasscode(pass){
  var salt = b64(rnd(16));
  var kek = await deriveKEK(pass, salt);
  var dekRaw = await aesDec(S.kek, S.vault.wrapU.iv, S.vault.wrapU.ct);
  var oldWrapU = S.vault.wrapU;
  S.vault.wrapU = Object.assign({ salt: salt }, await aesEnc(kek, dekRaw));
  var text = await encryptContent();
  try {
    if(!S.sha) S.sha = await apiSha();
    S.sha = await putVault(text, S.sha, 'vault: passcode changed');
  } catch(e){
    /* the server still holds the old passcode: this device must stay on it,
       otherwise the lock screen and the vault file disagree */
    S.vault.wrapU = oldWrapU;
    throw e;
  }
  S.kek = kek;
  authSave({ v:1, salt: salt, iter: ITER, tok: await aesEnc(kek, enc(S.token)) });
  S.vault = JSON.parse(text);
  cachePut(text);
}

async function saveContent(){
  var text = await encryptContent();
  try {
    if(!S.sha) S.sha = await apiSha();
    S.sha = await putVault(text, S.sha, 'vault: ' + (S.content.projects.length) + ' projects');
    S.vault = JSON.parse(text);
    cachePut(text);
    S.dirty = false;
    lsDel(LS.pending);
    S.offline = false;
    return true;
  } catch(e){
    S.dirty = true;
    lsSet(LS.pending, { text: text, at: Date.now() });
    cachePut(text);
    throw e;
  }
}

/* ---------- projects ---------- */
function newProject(){
  return {
    id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2,6),
    name: { ar:'', en:'' },
    tag: { ar:'', en:'' },
    parent: '',
    status: { ar:'', en:'' },
    decisions: [],
    links: [],
    waiting: [],
    next: { ar:'', en:'' },
    files: [],
    updated: new Date().toISOString()
  };
}
function findProject(id){
  var ps = S.content.projects;
  for(var i=0;i<ps.length;i++) if(ps[i].id === id) return ps[i];
  return null;
}

/* ---------- ui helpers used by views ---------- */
function esc(s){
  return String(s == null ? '' : s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function safeUrl(u){
  u = String(u || '').trim();
  if(!u) return '';
  if(/^https?:\/\//i.test(u)) return u;
  return 'https://' + u;
}
function fmtDate(iso){
  if(!iso) return '';
  try {
    var d = new Date(iso);
    var p = function(n){ return (n<10?'0':'') + n; };
    return d.getFullYear() + '-' + p(d.getMonth()+1) + '-' + p(d.getDate());
  } catch(e){ return ''; }
}
function toast(msg){
  var box = document.getElementById('toast');
  if(!box) return;
  box.innerHTML = '<div>' + esc(msg) + '</div>';
  clearTimeout(toast._t);
  toast._t = setTimeout(function(){ box.innerHTML = ''; }, 2600);
}
function setLang(l){
  S.lang = (l === 'en') ? 'en' : 'ar';
  lsSet(LS.lang, S.lang);
  document.documentElement.lang = S.lang;
  document.documentElement.dir = (S.lang === 'en') ? 'ltr' : 'rtl';
  var b = document.getElementById('btnLang');
  if(b) b.textContent = (S.lang === 'en') ? 'ع' : 'EN';
}
function loadLang(){ var l = lsGet(LS.lang); if(l) setLang(l); }

/* ============================================================
   Files: encrypted in the browser with the vault content key,
   stored in the repo as ciphertext only.
   File layout on disk: 12-byte IV || AES-GCM ciphertext
   ============================================================ */
var FILE_MAX = 4 * 1024 * 1024;      /* 4 MB per file */
var FILES_DIR = 'files/';

function fileApi(path){ return 'https://api.github.com/repos/' + REPO + '/contents/' + path; }

function humanSize(n){
  if(n < 1024) return n + ' B';
  if(n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
  return (n / (1024 * 1024)).toFixed(1) + ' MB';
}

async function putBinary(path, bytes, message){
  if(!S.token) throw new Error('no key');
  var sha = null;
  try {
    var g = await fetch(fileApi(path) + '?t=' + Date.now(), {
      headers: { 'Authorization': 'Bearer ' + S.token, 'Accept': 'application/vnd.github+json' },
      cache: 'no-store'
    });
    if(g.ok){ var gj = await g.json(); sha = gj.sha || null; }
  } catch(e){}
  var body = { message: message || ('file ' + path), content: b64(bytes), branch: 'main' };
  if(sha) body.sha = sha;
  var r = await fetch(fileApi(path), {
    method: 'PUT',
    headers: {
      'Authorization': 'Bearer ' + S.token,
      'Accept': 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  if(!r.ok){
    var m = 'HTTP ' + r.status;
    try { var j = await r.json(); if(j && j.message) m = j.message; } catch(e){}
    throw new Error(m);
  }
  var out = await r.json();
  return out.content && out.content.sha;
}

async function getBinary(path){
  /* same origin first (the repo is served by Pages), API as fallback */
  try {
    var r = await fetch(path + '?t=' + Date.now(), { cache: 'no-store' });
    if(r.ok) return await r.arrayBuffer();
  } catch(e){}
  if(S.token){
    var g = await fetch(fileApi(path) + '?t=' + Date.now(), {
      headers: { 'Authorization': 'Bearer ' + S.token, 'Accept': 'application/vnd.github+json' },
      cache: 'no-store'
    });
    if(g.ok){ var j = await g.json(); return unb64(j.content.replace(/\n/g, '')).buffer; }
  }
  throw new Error('file missing');
}

async function deleteBinary(path){
  if(!S.token) throw new Error('no key');
  var sha = null;
  var g = await fetch(fileApi(path) + '?t=' + Date.now(), {
    headers: { 'Authorization': 'Bearer ' + S.token, 'Accept': 'application/vnd.github+json' },
    cache: 'no-store'
  });
  if(g.ok){ var gj = await g.json(); sha = gj.sha; }
  if(!sha) return true;
  var r = await fetch(fileApi(path), {
    method: 'DELETE',
    headers: {
      'Authorization': 'Bearer ' + S.token,
      'Accept': 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ message: 'delete ' + path, sha: sha, branch: 'main' })
  });
  return r.ok;
}

async function encryptBytes(buf){
  var iv = rnd(12);
  var ct = await subtle.encrypt({ name: 'AES-GCM', iv: iv }, S.dek, buf);
  var out = new Uint8Array(12 + ct.byteLength);
  out.set(iv, 0);
  out.set(new Uint8Array(ct), 12);
  return out;
}

async function decryptBytes(buf){
  var u8 = new Uint8Array(buf);
  var iv = u8.slice(0, 12);
  var ct = u8.slice(12);
  return subtle.decrypt({ name: 'AES-GCM', iv: iv }, S.dek, ct);
}

async function addFileToProject(projectId, file){
  var p = findProject(projectId);
  if(!p) throw new Error('no project');
  if(file.size > FILE_MAX) throw new Error('too-big');
  if(!S.token) throw new Error('no key');
  var buf = await file.arrayBuffer();
  var enc = await encryptBytes(buf);
  var id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  var path = FILES_DIR + id + '.enc';
  await putBinary(path, enc, 'file: ' + (file.name || 'file'));
  if(!p.files) p.files = [];
  p.files.push({
    id: id,
    name: file.name || 'file',
    size: file.size,
    mime: file.type || 'application/octet-stream',
    path: path,
    added: new Date().toISOString()
  });
  p.updated = new Date().toISOString();
  S.dirty = true;
  await saveContent();
  S.dirty = false;
  return true;
}

async function openProjectFile(entry){
  var buf = await getBinary(entry.path);
  var plain = await decryptBytes(buf);
  var blob = new Blob([plain], { type: entry.mime || 'application/octet-stream' });
  var url = URL.createObjectURL(blob);
  var isView = /^image\//.test(entry.mime) || entry.mime === 'application/pdf';
  if(isView){
    var w = window.open(url, '_blank');
    if(!w){
      var a = document.createElement('a');
      a.href = url; a.download = entry.name;
      document.body.appendChild(a); a.click(); a.remove();
    }
  } else {
    var a2 = document.createElement('a');
    a2.href = url; a2.download = entry.name;
    document.body.appendChild(a2); a2.click(); a2.remove();
  }
  setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
}

async function removeProjectFile(projectId, fileId){
  var p = findProject(projectId);
  if(!p || !p.files) return;
  var entry = null;
  p.files = p.files.filter(function(f){ if(f.id === fileId){ entry = f; return false; } return true; });
  p.updated = new Date().toISOString();
  S.dirty = true;
  try {
    if(entry && entry.path) await deleteBinary(entry.path);
    await saveContent();
    S.dirty = false;
  } catch(e){
    throw e;
  }
}
