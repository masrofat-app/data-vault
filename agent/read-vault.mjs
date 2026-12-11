#!/usr/bin/env node
/* ============================================================
   Data Vault — agent reader/writer
   Usage:
     node read-vault.mjs vault.json <agent-key-file>            -> prints the decrypted vault JSON
     node read-vault.mjs vault.json <agent-key-file> --write in.json > vault.json
     node read-vault.mjs vault.json <agent-key-file> --file files/xx.enc --out name.pdf
   The agent key file holds the P-256 private scalar as one base64url line.
   It lives in the user's Instinct vault.
   Attachments are AES-GCM with the vault content key, stored as
   12-byte IV || ciphertext.
   ============================================================ */
import crypto from 'crypto';
import fs from 'fs';

const { webcrypto } = crypto;
const subtle = webcrypto.subtle;

const [vaultPath, keyPath, mode, inPath] = process.argv.slice(2);
if (!vaultPath || !keyPath) {
  console.error('usage: node read-vault.mjs vault.json <agent-key-file> [--write content.json]');
  process.exit(2);
}

const b64 = b => Buffer.from(b).toString('base64');
const unb64 = s => Buffer.from(s, 'base64');

const vault = JSON.parse(fs.readFileSync(vaultPath, 'utf8'));
const keyB64 = fs.readFileSync(keyPath, 'utf8').trim();
const dRaw = Buffer.from(keyB64, 'base64url');
const ecdh = crypto.createECDH('prime256v1');
ecdh.setPrivateKey(dRaw);
const rawPub = ecdh.getPublicKey();
const privJwk = {
  kty: 'EC', crv: 'P-256',
  x: Buffer.from(rawPub.subarray(1, 33)).toString('base64url'),
  y: Buffer.from(rawPub.subarray(33, 65)).toString('base64url'),
  d: Buffer.from(dRaw).toString('base64url')
};

const rk = await subtle.importKey('jwk', privJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
if (!vault.wrapA || !vault.wrapA.epk) { console.error('vault.json has no agent wrap (wrapA)'); process.exit(3); }
const epk = await subtle.importKey('jwk', vault.wrapA.epk, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
const wrapKey = await subtle.deriveKey({ name: 'ECDH', public: epk }, rk, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
let dekRaw;
try {
  dekRaw = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(vault.wrapA.iv) }, wrapKey, unb64(vault.wrapA.ct));
} catch (e) {
  console.error(
    'AGENT KEY MISMATCH: this key does not open ' + vaultPath + '.\n' +
    'The app wraps the content key with the PUBLIC half in keys.js, so the private half must be the\n' +
    'same keypair: the vault entry \u00abData Vault agent key\u00bb. If keys.js was regenerated since that\n' +
    'entry was saved, the entry is one generation behind. Fix it with the key that matches the app:\n' +
    '  tools vault update --kind login --name "Data Vault agent key" --password-path <file with the key>\n' +
    '  tools vault write-file --name "Data Vault agent key" --key password --return-channel <channel>\n' +
    'then run this reader again against the live vault.json and confirm it prints the projects.\n' +
    'Do not regenerate keys.js to match an old key: that would make every installed app unable to read.');
  process.exit(4);
}
const dek = await subtle.importKey('raw', dekRaw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);

if (mode === '--file') {
  const outIdx = process.argv.indexOf('--out');
  const outPath = outIdx > 0 ? process.argv[outIdx + 1] : null;
  if (!inPath || !outPath) { console.error('--file needs <enc path> --out <output path>'); process.exit(2); }
  const raw = fs.readFileSync(inPath);
  if (raw.length < 13) { console.error('that file is too small to be an encrypted attachment'); process.exit(6); }
  const iv = raw.subarray(0, 12);
  const ct = raw.subarray(12);
  try {
    const plain = await subtle.decrypt({ name: 'AES-GCM', iv: iv }, dek, ct);
    fs.writeFileSync(outPath, Buffer.from(plain));
    console.log('decrypted ' + inPath + ' -> ' + outPath + ' (' + Buffer.from(plain).length + ' bytes)');
    process.exit(0);
  } catch (e) {
    console.error('This attachment did not decrypt with the vault key. It was not written by this vault, or the file is truncated. Do not overwrite it; report the path.');
    process.exit(5);
  }
}

if (mode === '--write') {
  if (!inPath) { console.error('--write needs a content JSON path'); process.exit(2); }
  const content = JSON.parse(fs.readFileSync(inPath, 'utf8'));
  content.updated = new Date().toISOString();
  const iv = crypto.randomBytes(12);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, dek, new TextEncoder().encode(JSON.stringify(content)));
  vault.data = { iv: b64(iv), ct: b64(ct) };
  vault.updated = content.updated;
  process.stdout.write(JSON.stringify(vault, null, 2) + '\n');
} else {
  let plain;
  try {
    plain = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(vault.data.iv) }, dek, unb64(vault.data.ct));
  } catch (e) {
    console.error('The agent wrap opened, but the content itself did not decrypt. The vault file is damaged or was written by a different vault; do not overwrite it. Report this to the parent with the vault path.');
    process.exit(5);
  }
  process.stdout.write(new TextDecoder().decode(plain) + '\n');
}
