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
