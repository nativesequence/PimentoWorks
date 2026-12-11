# Pimento Works Recovery

Recovery runs as a private pilot. Keep the production Pimento Works domain, customer communications and live CRM writes outside this deployment.

## Release map

- The owner-only Site hosts the phone interface. Its version 3 source commit is `40b81b4dff87f7599a987c773b701e1db1d204f9`. The public repo's existing local Callback Desk is separate. Keep existing encrypted workspaces on the original origin.
- The same-origin Site handler uses `gateway.mjs` for POST /api/recovery and GET /api/health. Only mount it behind authenticated Sites ingress, where the platform supplies the user ID. Never accept this identity header on an unrestricted Worker.
- The dedicated recovery service accepts signed requests and provider events. Its D1 binding is `DB`. Its two-minute cron checks four eligible locations per run. Polling a connected CallRail line occurs after at least five minutes without a successful sync. Actual intervals grow with the number of locations. A stale list needs operator review.
- Run `node --test tests/callback-recovery.test.mjs` and `node tools/recovery/build.mjs /tmp/recovery-worker.mjs` from the repository root. The output is an ESM Worker. Keep it outside static assets. Apply schema.sql to a fresh, isolated D1 database. Do not overwrite a live database to resolve a deployment issue.

## Configuration

Bind GATE_KEY and RECOVERY_URL on both services. The gateway signs short-lived request envelopes using a random shared secret. Keep the service hostname restricted in the gateway. Bind DATA_KEY on the service as 32 random bytes encoded in Base64. It encrypts provider credentials and device endpoints using AES-GCM with a location or endpoint identifier as associated data. Preserve the encryption key on redeploy. Rotation requires re-encrypting existing values. Business records are readable within the authorized D1 account. The cloud workspace is separate from the original browser-only vault.

VAPID is a P-256 signing JWK stored as a service secret. PUSH_PUBLIC is the corresponding Base64URL-encoded uncompressed public key. Push bodies contain no caller data. Notifications require the device owner's consent. The Friday prompt begins at 20:00 UTC. Delivery depends on the browser and push service. No customer messages are generated.

## Before inviting any business

1. Confirm the Site health path returns 200 with ok true. A direct signed service probe alone does not cover the Site gateway. If it fails, compare the live environment revision, hostname, signing response and upstream status without printing credentials. Do not remove identity or signature checks.
2. With the owner signed in, create a synthetic workspace, reopen it on another device, log a retry and verify that a simultaneous edit cannot overwrite a newer change. Use a separate account to verify access denial. One operator can join with an expiring code only after receiving private Site access. Revoke that access when the relationship ends.
3. Verify the customer's dedicated forwarding number and voicemail using test calls. Check the actual tracking number, account, company and tracker. Enter credentials in the private settings form. Keep API credentials out of source, chat and exports. A mixed personal line needs manual entry. A personal dialer may expose the owner's cell number.
4. Connect CallRail post-call, outbound post-call and modification events to the location's call URL. Require Signature-256 with the company key. Import summaries only if the account includes them and the business enables them. The system uses provider summaries and simple priority rules. It does not record audio.
5. Connect an authorized website or dispatch integration using the per-location dispatch URL and signing key. Sign the exact UTF-8 request body with HMAC-SHA256. Put the Base64 MAC in Signature-256. The signed body includes sentAt in UNIX milliseconds within five minutes. See Settings for JSON examples. Job dates use milliseconds, amounts use integer cents and invoice IDs should be unique. CSV dollar amounts use amount_usd. CSVs contain personal information.
6. Replay duplicates, answered calls, cancellations and same-number conflicts. Confirm that an estimate stays outside invoiced revenue. Check after-call outcomes, On a Job, browser alerts and the stale-data warning on a real phone. Confirm the owner wants contact before dialing. Only a person initiates calls.
7. Monitor the 1.45 MB per-location state guard, the import limit of 500 rows per batch and the 40-location account cap. Keep regular authorized exports. Snapshot storage is for the pilot. Move to event and invoice tables and a durable retry queue before scaling. Reconcile unresolved or missing provider events with the source logs.

## Evidence

Results group inquiries by their date of first contact. An invoice on a completed job, an owner-entered amount and an outstanding estimate have separate totals. A matched invoice does not establish cash collection or incremental revenue. An absent recorded callback does not prove the owner never called.
