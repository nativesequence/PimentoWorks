import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EmailCopy } from '../src/core/types.ts';
import { renameRecipient } from '../ui/recipient-name.ts';
import { makeHarness } from './helpers.ts';
import { removeOpeningAddress } from '../src/core/email-copy.ts';

function draft(overrides: Partial<EmailCopy> = {}): EmailCopy {
  return {
    t1Subject: 'A note for Riley',
    t1SubjectVariants: ['Riley, a quick note', 'Another idea for Riley'],
    t1Greeting: 'Hi Riley,',
    t1Opening: 'Riley, I added a custom sentence.',
    t1CardTitle: 'Checkup for Riley Electric',
    t1CardBody: 'Here are the details.',
    t1Context: "I'm Riley, the sender. Thanks, Riley. See https://example.com/Riley or Riley@example.com.",
    t1ReplyLead: 'What do you think, Riley?',
    menu: ['Yes, Riley', 'Later', 'No'],
    snapshot: [{ label: 'Website', status: 'good', line: 'Evidence for Riley Electric' }],
    t2Subject: 'Re: A note for Riley',
    t2Headline: 'Riley, one reminder',
    t2Opening: 'Does this help, Riley?',
    t2Closing: 'Your call, Riley.',
    t3Subject: 'Re: A note for Riley',
    t3Body: 'Closing the loop, Riley. Rileys and Riley-Jo are other names.',
    ...overrides,
  };
}

test('committed first-name change updates all three touches without rewriting other copy', () => {
  const original = draft();
  const got = renameRecipient(original, 'Riley', '  Zoë  ', 'Riley Electric');
  assert.equal(got.t1Greeting, 'Hi Zoë,');
  assert.equal(got.t1Opening, 'Zoë, I added a custom sentence.');
  assert.equal(got.t1Subject, 'A note for Zoë');
  assert.deepEqual(got.t1SubjectVariants, ['Zoë, a quick note', 'Another idea for Zoë']);
  assert.equal(got.t1CardTitle, original.t1CardTitle);
  assert.equal(got.t1Context, "I'm Riley, the sender. Thanks, Zoë. See https://example.com/Riley or Riley@example.com.");
  assert.equal(got.t1ReplyLead, 'What do you think, Zoë?');
  assert.deepEqual(got.menu, ['Yes, Zoë', 'Later', 'No']);
  assert.equal(got.t2Headline, 'Zoë, one reminder');
  assert.equal(got.t2Opening, 'Does this help, Zoë?');
  assert.equal(got.t2Closing, 'Your call, Zoë.');
  assert.equal(got.t2Subject, 'Re: A note for Zoë');
  assert.equal(got.t3Subject, 'Re: A note for Zoë');
  assert.equal(got.t3Body, 'Closing the loop, Zoë. Rileys and Riley-Jo are other names.');
  assert.equal(got.snapshot, original.snapshot);
  assert.equal(original.t1Greeting, 'Hi Riley,');
});

test('repeated changes use the current name and handle regex punctuation literally', () => {
  const a = renameRecipient(draft(), 'Riley', 'A.J.');
  const b = renameRecipient(a, 'A.J.', 'Cam');
  assert.equal(b.t1Greeting, 'Hi Cam,');
  assert.equal(b.t1Opening, 'Cam, I added a custom sentence.');
  assert.equal(renameRecipient(b, 'Cam', 'Cam'), b);
});

test('clearing the name neutralizes the greeting and opening', () => {
  const a = renameRecipient(draft({ t1Opening: 'Riley, your request page is easy to find.' }), 'Riley', '');
  assert.equal(a.t1Greeting, 'Hi there,');
  assert.equal(a.t1Opening, 'Your request page is easy to find.');
});

test('adding a name to an unnamed draft changes the greeting, not everyday uses of there', () => {
  const a = draft({ t1Greeting: 'Hello there,', t1Opening: "There is a form there." });
  const b = renameRecipient(a, '', 'Cameron');
  assert.equal(b.t1Greeting, 'Hello Cameron,');
  assert.equal(b.t1Opening, a.t1Opening);
});

test('the preview API renders the same updated recipient in HTML and plain text', async () => {
  const h = makeHarness();
  const updated = renameRecipient(draft(), 'Riley', 'Morgan', 'Riley Electric');
  const response = await h.req('/api/preview', {
    method: 'POST',
    body: JSON.stringify({ step: 1, company: 'Riley Electric', firstName: 'Morgan', copy: updated, subjectVariant: 0 }),
  });
  assert.equal(response.status, 200);
  const preview = await response.json() as { html: string; text: string; subject: string };
  assert.equal(preview.subject, 'Morgan, a quick note');
  for (const rendition of [preview.html, preview.text]) {
    assert.match(rendition, /Hi Morgan,/);
    assert.match(rendition, /I added a custom sentence/);
    assert.doesNotMatch(rendition, /Morgan, I added a custom sentence/);
    assert.match(rendition, /Checkup for Riley Electric/i);
    assert.doesNotMatch(rendition, /Hi Riley,/);
  }
});

test('the first, second and third email previews remove only the leading recipient address', async () => {
  const h = makeHarness();
  const copy = draft({
    t1Opening: 'Riley, the contact page offers a phone number and a form. Riley Electric is the company.',
    t2Opening: 'Riley, the room closes tomorrow.',
    t3Body: 'Riley, I am closing the file for now.',
  });
  const expected = [
    /The contact page offers a phone number and a form\. Riley Electric is the company\./,
    /The room closes tomorrow\./,
    /I am closing the file for now\./,
  ];
  for (const step of [1, 2, 3]) {
    const response = await h.req('/api/preview', {
      method: 'POST',
      body: JSON.stringify({ step, company: 'Riley Electric', firstName: 'Riley', copy }),
    });
    assert.equal(response.status, 200);
    const preview = await response.json() as { html: string; text: string };
    for (const rendition of [preview.html, preview.text]) assert.match(rendition, expected[step - 1]);
    if (step === 1) assert.match(preview.text, /^Hi Riley,/);
  }
});

test('existing synthesized draft opens without a repeat and no new research runs', async () => {
  const h = makeHarness();
  const synthesis = h.anthropic.synth!;
  (synthesis.email as Record<string, unknown>).opening = 'Dana, the contact page lists two ways to reach the team.';
  const response = await h.req('/api/prospects', {
    method: 'POST',
    body: JSON.stringify({ csv: 'company,website,email,first name\nAcme Robotics,acme.example,dana@acme.example,Dana', research: true }),
  });
  const rows = await response.json() as { ids: string[] };
  await h.app.runDue();
  const calls = h.calls.length;
  const got = h.app.draftFor(rows.ids[0]);
  assert.equal(got.copy.t1Greeting, 'Hi Dana,');
  assert.equal(got.copy.t1Opening, 'The contact page lists two ways to reach the team.');
  assert.equal(h.calls.length, calls);
});

test('the name must be a leading direct address, with punctuation handled literally', () => {
  assert.equal(removeOpeningAddress('A.J., the phone is listed. Thanks, A.J.', 'A.J.'), 'The phone is listed. Thanks, A.J.');
  assert.equal(removeOpeningAddress('Riley Electric, our review found a form.', 'Riley'), 'Riley Electric, our review found a form.');
  assert.equal(removeOpeningAddress('Riley, good news.', null), 'Riley, good news.');
  assert.equal(removeOpeningAddress('Riley, déjà vu.', 'Riley'), 'Déjà vu.');
});
