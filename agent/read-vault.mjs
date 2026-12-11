#!/usr/bin/env node
/* ============================================================
   Data Vault — agent reader/writer
   Usage:
     node read-vault.mjs vault.json <agent-key-file>            -> prints the decrypted vault JSON
     node read-vault.mjs vault.json <agent-key-file> --write in.json > vault.json
   The agent key file holds the RSA private key as one base64 line
   (PKCS#8 DER). It lives in the user's Instinct vault.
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
const dekRaw = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(vault.wrapA.iv) }, wrapKey, unb64(vault.wrapA.ct));
const dek = await subtle.importKey('raw', dekRaw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);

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
  const plain = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(vault.data.iv) }, dek, unb64(vault.data.ct));
  process.stdout.write(new TextDecoder().decode(plain) + '\n');
}
