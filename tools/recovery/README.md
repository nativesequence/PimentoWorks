# Pimento Works Recovery

Recovery runs as a private pilot. Keep the production Pimento Works domain, customer communications and live CRM writes outside this deployment.

## Release map

- The owner-only Site hosts the phone interface. Product v12 is Site revision 9, source `ab8888513377d69360ab1e7acc16db13aba11a5a`. The public repo's existing local Callback Desk is separate. Keep existing encrypted workspaces on the original origin.
- The same-origin Site handler uses `gateway.mjs` for POST /api/recovery and GET /api/health. Only mount it behind authenticated Sites ingress, where the platform supplies the user ID. Never accept this identity header on an unrestricted Worker.
- The dedicated recovery service accepts signed requests and provider events. Its D1 binding is `DB`. Its two-minute cron checks four eligible locations per run. Polling a connected CallRail line occurs after at least five minutes without a successful sync. Actual intervals grow with the number of locations. A stale list needs operator review.
- Use Node 24 and run `node --test tests/callback-*.test.mjs tools/edge/callback-line.test.mjs` from the repository root. Build the service using `node tools/recovery/build.mjs /tmp/recovery-worker.mjs`. Build its authenticated frontend separately using `node tools/recovery/build-phone.mjs /tmp/recovery-phone.mjs` with an unused destination file. Each output is an ESM Worker. Keep it outside static assets. Apply schema.sql to a fresh, isolated D1 database. Do not overwrite a live database to resolve a deployment issue.

## Using the queue

- Personal phones require manual capture. Choose **Add inquiry**, enter a business caller's number, and save. By default this records a missed call received now. Expand **Time, source and notes** to correct the time or identify a form or voicemail. No personal call history is read.
- **Ready** shows callers due now. **Later** holds scheduled retries. **Estimates** also includes open estimates waiting for another attempt. Verify uncertain matches in **Review**. The dialer can expose the owner's caller ID.
- Choose **Prepare callback** on a ready cloud inquiry. This reserves the number to the current tab for up to ten minutes and checks the latest saved record. Release the hold if you are not calling. A disposition, booking or review can clear the hold. A lost tab leaves a hold until it expires. A reservation does not track an actual phone call. Refresh any v7 tabs before testing. Contact controls are withheld if the record, line or access changed, or the check failed. This is a snapshot. A booking made after the check or outside the connected feed may still be missing. Confirm the dispatch record if there is any doubt. Never use this as a substitute for a live dispatch integration.
- When two operators save concurrently, only a change to an unaffected inquiry gets one automatic retry. For conflicts, keep the dialog open, copy notes, and review the latest record. Only Smart capture can save an encrypted draft on explicit request.
- The **Results** source rows use the source recorded on each inquiry. Select a source for its underlying calls. Median response and the 15-minute count use the first timed attempt per inquiry and exclude inquiries with no usable attempt time. The missed-call count uses the event time and reflects corrections. The follow-up check includes open or held inquiries without an attempt since the last miss in the period. The remaining Results metrics use first inquiry dates.

## Version 8 workflows

- **Morning briefing** uses the configured time zone, prior working day close and current opening. Legacy locations without preferences use 5 PM yesterday to 8 AM today in device time. Due now counts overdue deadlines. A new inquiry is actionable right away, before its 15-minute target. Select a number for records. Estimates include pending estimates carried into retry or review.
- **Schedule callback** saves a future time without creating an attempt. Use **Later** to reschedule or download a calendar file. Calendar files contain no customer details and do not update automatically. The dial action stays hidden until the chosen time. Check the latest dispatch status before calling.
- **Audit** defaults to the last complete calendar month. The 7- and 30-day windows roll to the current time. In Demo Data the previous month is a separate read-only example. The rolling windows use the practice queue. Select counts to inspect records. Print summary omits individual inquiry details.
- **Compare files** reads up to 500 rows and 450 KB per CSV in memory. Download templates in the dialog. Use one location, include the year, time and time zone, and include subsequent job changes. Answered calls and voicemail are inbound. Forms and outbound calls are excluded from inbound volume. Use the same customer and service labels in both files. Ambiguous matches require review. Leave the audit or clear the preview to discard the comparison. Settings imports are separate and change the active workspace.
- The modeled opportunity uses distinct missed inquiries with no later recorded attempt, after removing closed jobs, unresolved conflicts, open estimates and future callbacks. The defaults of $650, 35% and ten open slots are examples. Gross opportunity is the lesser of expected jobs and open slots times job value. Verify gaps against dispatch before outreach. There is no automatic outreach.
## Recovery v9 to v12

**Results and Audit**

Open Results for 7 or 30 days, with a comparison against the preceding period. Select a heatmap cell to see the underlying inquiries. Open estimates use 48 hours, 7 days and 14 days since the latest quote, call or attempt. Select How it works for the six score components. A missing denominator removes the weight. Callback reservations do not count as attempts. Team members need a note to confirm recovery on a missed inquiry. Invoices on recovered jobs are included in total invoices. Payment evidence is separate. Mark an inquiry declined or a booking canceled to log a loss reason.

The channel report matches trimmed case-insensitive source names to spend. Use one source label per paid account. Enter daily USD costs in Results. ROAS uses recorded collections divided by spend. Modeled ROI also applies the contribution margin from Settings. Partial coverage, seasonality and attribution errors affect both. The 45% practice assumption is fictional. No margin is assumed for a new location. Download the weekly PDF from Results or the selected audit PDF from Audit. Both contain aggregate data. Review missing sources before sharing. Weekly snapshots retain up to 52 Fridays.

**Personal phone**

Smart capture parses typed or pasted notes, text transcripts, screenshots and browser dictation. Select one number from a multi-number input and recheck names, timestamps and service. The app never reads the personal call log. Manual entries are checked by number and minute. CSV, CallRail and Twilio imports compare exact timestamps, direction and phone across providers. Distinct same-provider IDs may be separate calls.

On supported browsers a first online visit installs a shell for offline capture. It excludes API responses. Choose Save encrypted draft to protect the current text with AES-GCM and PBKDF2-SHA256 using 600,000 iterations. Unlock on the same device, open the intended location online, review and save the inquiry, then remove the draft. Do not rely on browser storage as a backup. Speech recognition may send audio to the browser provider. On first use without native text detection, the browser requests pinned Tesseract.js 6.0.1, its 6.1.2 engine and English language data from jsDelivr, verifies the SHA-256 digests and caches those assets. Screenshot processing runs locally.

**Read-only providers**

Use a dedicated business account scoped to one location. Credentials are encrypted on the Worker. Use the smallest permissions the provider offers. The importer uses an access token or API key supplied by an authorized owner. It has no delegated OAuth renewal. Replace expired credentials in Settings. Optional automatic reads become eligible every 15 minutes. The scheduler selects one eligible integration per location per pass. Review skipped or limited results and reconcile source exports separately. Removing a connection keeps imported business records. No provider booking, outbound message or change to advertising is initiated.

| Provider | Data and per-refresh coverage |
| --- | --- |
| Jobber | GraphQL clients, jobs and quotes, up to 100 per group. Review a matching open quote in inquiry details before linking it. |
| Housecall Pro | API key, first 100 jobs and 100 estimates. |
| ServiceTitan | Tenant ID, app key and bearer token. Up to 12 recently modified jobs, contacts and completed-job invoices over 30 days. |
| QuickBooks Online | Company ID and bearer token. Optional sandbox. Latest 500 invoices and payments. Requires a unique USD document number and amount match with matching customer payment lines and balance. Verify credits, refunds and duplicate numbers in accounting. |
| Google Ads | Customer ID, developer token and bearer token. Last 30 days of daily USD costs in the matching business time zone. Uses the source label supplied, default Google Ads. |
| Google Calendar | Calendar ID and bearer token. Free/busy intervals for 15 days. Next open 15 minutes checks the working schedule and recent busy intervals. Confirm separately with dispatch. |
| Twilio | Account SID, auth token and business number. Up to 500 recent inbound busy or unanswered calls over eight days. Completed status alone cannot establish who answered. |

**Operations and recovery**

Keep Site access private. Location invitations do not grant Site access. Owners manage one-use 30-minute codes, settings, connections, backups, spending, retention and test billing. Operators work the shared queue. Viewers can read customer records and reports, including downloads. Grant this role only to people who can handle the data. Names identify assignments. Escalation flags overdue work for the team after the location delay. On a job pauses push. A visible, idle tab checks versions every six seconds. Same-origin tabs signal saves using BroadcastChannel. Dialogs defer refresh to preserve unsaved edits. Conflicts require review.

Apply schema.sql before deploying. The D1 location overview uses a tenant-scoped, indexed inquiry projection updated atomically with guarded saves. The original pilot had zero locations at migration. Backfill the projection before using the indexed overview on any other populated database. Individual locations still load full state. Gzip begins at 1 MB. Large saves use versioned segments when packed data exceeds 1.45 MB. The logical limit is 16 MB per location. Do not roll back to a reader that cannot resolve segments. Export before archiving.

Automatic daily and manual recovery copies live in the same D1 database for seven days. They protect against editing mistakes. Maintain independent exports for loss of the database. Restore creates a safety copy and clears assignments and reservations. It cannot restore credentials, team membership or subscriptions. Retention is off by default. Enabling retention removes eligible closed records during scheduled checks. The activity list covers recent workspace changes. Offboarding revokes membership and disconnects providers while keeping business records for the owner. Use Settings to download a private JSON export and handle billing separately.

Stripe is test-only. Set STRIPE_TEST_KEY and STRIPE_PRICE_ID on the service using a test secret and recurring test price. Configure the test portal in the same account. Checkout and portal return to the private app. Refresh status from the subscription dialog after returning. This does not grant entitlements, collect live payments or automatically reconcile Stripe events.

## Configuration

Bind GATE_KEY and RECOVERY_URL on both services. The gateway signs short-lived request envelopes using a random shared secret. Keep the service hostname restricted in the gateway. Bind DATA_KEY on the service as 32 random bytes encoded in Base64. It encrypts provider credentials and device endpoints using AES-GCM with a location or endpoint identifier as associated data. Preserve the encryption key on redeploy. Rotation requires re-encrypting existing values. Business records are readable within the authorized D1 account. The cloud workspace is separate from the original browser-only vault.

VAPID is a P-256 signing JWK stored as a service secret. PUSH_PUBLIC is the corresponding Base64URL-encoded uncompressed public key. Push bodies contain no caller data. Notifications require the device owner's consent. The Friday prompt begins at 3 PM in the business time zone, subject to the location alert settings. Delivery depends on the browser and push service. No customer messages are generated.

## Before inviting any business

1. Confirm the Site health path returns 200 with ok true. The private Site also accepts POST /api/health with the X-Check header set to storage. This checks write, booking, read, wrong account, stale version and deletion in one synthetic transaction. A direct signed service probe alone does not cover the Site gateway. The diagnostic does not test an actual browser identity. If it fails, compare the live environment revision, hostname, signing response and upstream status without printing credentials. Do not remove identity or signature checks.
2. With the owner signed in, create a synthetic workspace, reopen it on another device, log a retry and verify that a simultaneous edit cannot overwrite a newer change. Use a separate account to verify access denial. Each invited operator or viewer needs private Site access before joining with a separate expiring code. Revoke that access when the relationship ends.
3. Verify the customer's dedicated forwarding number and voicemail using test calls. Check the actual tracking number, account, company and tracker. Enter credentials in the private settings form. Keep API credentials out of source, chat and exports. A mixed personal line needs manual entry. A personal dialer may expose the owner's cell number.
4. Connect CallRail post-call, outbound post-call and modification events to the location's call URL. Require Signature-256 with the company key. Import summaries only if the account includes them and the business enables them. The system uses provider summaries and simple priority rules. It does not record audio.
5. Connect an authorized website or dispatch integration using the per-location dispatch URL and signing key. Sign the exact UTF-8 request body with HMAC-SHA256. Put the Base64 MAC in Signature-256. The signed body includes sentAt in UNIX milliseconds within five minutes. See Settings for JSON examples. Job dates use milliseconds, amounts use integer cents and invoice IDs should be unique. CSV dollar amounts use amount_usd. CSVs contain personal information.
6. Replay duplicates, answered calls, cancellations and same-number conflicts. Confirm that an estimate stays outside invoiced revenue. Check after-call outcomes, On a Job, browser alerts and the stale-data warning on a real phone. Confirm the owner wants contact before dialing. Only a person initiates calls.
7. Monitor the per-location storage warning, the import limit of 500 rows per batch and the 40-location account cap. Keep regular authorized exports. Snapshot storage is for the pilot. For higher volumes, move remaining history reads to paged event and invoice tables and add a durable retry queue. Reconcile unresolved or missing provider events with the source logs.

## Evidence

Results group inquiries by their date of first contact. An invoice on a completed job, an owner-entered amount and an outstanding estimate have separate totals. A matched invoice does not establish cash collection or incremental revenue. An absent recorded callback does not prove the owner never called.
