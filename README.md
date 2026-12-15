# الداتا فولت — Data Vault

مرجع المشاريع: لكل مشروع الحالة الحالية، القرارات اللي اتاخدت، اللينكات والملفات،
المستني ومن مين، والخطوة الجاية. مش مدير مهام.

Live: https://masrofat-app.github.io/data-vault/

## What is public and what is not

The page, this README and every file in this repo are public. **The content is not.**
`vault.json` holds the projects encrypted with AES-256-GCM. The content key is a
random 32-byte key wrapped twice:

| wrap | key | who can unwrap it |
| --- | --- | --- |
| `wrapU` | PBKDF2-SHA256(passcode, 310000, salt) | the owner, in the app |
| `wrapA` | RSA-OAEP-SHA256, public half in `keys.js` | the agent, with the private half |

`wrapT` is a one-time bootstrap wrap (key derived from the sync key) that lets the
first setup adopt the seeded content. It is deleted, and the content key rotated,
the moment setup completes.

The page itself carries no secret. The sync key (a GitHub fine-grained/classic
token with contents write on this one repo) is typed once by the owner and kept
only in that browser, encrypted under the passcode.

## Agent: read the whole vault

1. `tools vault write-file --name "Data Vault agent key" --key password --return-channel <channel>`
   → returns a path in the tools sandbox.
2. `tools workspace put --path <that path>` → same path in the workspace box.
3. In the workspace box:

```bash
curl -s -o /tmp/vault.json https://masrofat-app.github.io/data-vault/vault.json
node agent/read-vault.mjs /tmp/vault.json <key path> | jq .
```

4. Delete the key file when done.

## Agent: write the vault

```bash
node agent/read-vault.mjs /tmp/vault.json <key path> --write content.json > /tmp/vault.new.json
# then PUT /tmp/vault.new.json to
#   https://api.github.com/repos/masrofat-app/data-vault/contents/vault.json
# with the account token, the current sha, base64 content and branch main
```

## Recovery

- Forgot the passcode: open the app, choose «استعادة على الجهاز ده», enter the
  passcode again with the sync key. If the passcode is gone entirely, an agent
  with the agent key can re-add a bootstrap wrap (`wrapT`) so a new passcode can
  be set; the content itself is never lost.
- New phone: same restore flow, passcode + sync key.
- The vault file is the authority on the passcode. If the copy stored in a
  browser is stale (passcode changed or the vault set up again in another
  browser), the lock screen checks the file with the passcode typed and, when
  the file opens, rebuilds the device copy instead of saying the passcode is
  wrong. If that browser cannot read its stored sync key, it opens read-only and
  says so; typing the sync key again in Settings restores saving.

## The one invariant: `keys.js` must match the agent key entry

The app wraps the content key with the **public** half in `keys.js`. The matching **private** half is the vault entry «Data Vault agent key». If the pair drifts, the app keeps working for its owner and the agent silently loses the ability to read.

Drift happens when `keys.js` is regenerated (the build script mints a new keypair whenever its local key file is missing, which it is after the vault has consumed it). Rules:

- Never regenerate `keys.js` for a vault that is already in use. If you must, update the vault entry in the same step, and run `agent/read-vault.mjs` against the live `vault.json` before reporting anything.
- The reader fails loudly on a mismatch (`AGENT KEY MISMATCH`, exit 4) with the two commands that fix it. Treat that message as the checklist.
- Changing the owner's passcode never touches the agent wrap: that path rewrites only `wrapU` and leaves the content key and `wrapA` alone.

## Attachments

A project can carry files. Each one is encrypted **in the browser** with the same
content key that unlocks the vault, before it leaves the phone, and stored in the
repo as `files/<id>.enc`. On disk the file is `12-byte IV || AES-GCM ciphertext`.
Nothing readable is ever uploaded, and the repo only ever holds ciphertext.

- Limit: 4 MB per file. The app refuses anything larger before it uploads and says
  the number in Arabic.
- The metadata (name, size, mime, path, date) lives in the vault JSON, so it is
  encrypted with everything else.

Agent recipe for one attachment:

```bash
curl -s -o /tmp/f.enc https://masrofat-app.github.io/data-vault/files/<id>.enc
node agent/read-vault.mjs /tmp/vault.json <agent-key-file> --file /tmp/f.enc --out /tmp/name.pdf
```
