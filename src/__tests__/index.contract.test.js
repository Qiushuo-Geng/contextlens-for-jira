'use strict';

/**
 * Offline contract tests for the resolver/action layer (`src/index.js`).
 *
 * These tests run in plain Node WITHOUT an Atlassian site, Forge runtime,
 * Jira instance or API key. They verify:
 *  - ADF normalization and Jira payload normalization shapes;
 *  - every registered action handler returns the structured brief the
 *    manifest declares (MCP tools / Rovo agent actions);
 *  - checklist state persists through the offline memory fallback;
 *  - the offline post-comment action prepares a comment but does NOT post;
 *  - manifest.yml keys and scopes line up with the exported handlers.
 *
 * Anything that would require a real Forge deployment (live Jira data,
 * Rovo Studio runtime, installation link) is explicitly out of scope here.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const idx = require('../index.js');

test('resolver handler is exposed as a callable DefinitionsHandler', () => {
  assert.equal(typeof idx.resolverHandler, 'function');
});

test('adfToPlainText handles null, string and nested ADF docs', () => {
  assert.equal(idx.adfToPlainText(null), '');
  assert.equal(idx.adfToPlainText(undefined), '');
  assert.equal(idx.adfToPlainText('plain text'), 'plain text');
  const doc = {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] },
      {
        type: 'paragraph',
        content: [{ type: 'text', text: ' world' }],
      },
    ],
  };
  assert.equal(idx.adfToPlainText(doc), 'Hello\nworld');
});

test('adfToPlainText preserves ordered lists so acceptance criteria parse in real Jira', () => {
  const doc = {
    type: 'doc',
    version: 1,
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Acceptance criteria:' }] },
      {
        type: 'orderedList',
        content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Panel shows open gaps.' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Checklist persists in Forge Storage.' }] }] },
        ],
      },
    ],
  };
  const plain = idx.adfToPlainText(doc);
  assert.match(plain, /Acceptance criteria:\n1\. Panel shows open gaps\.\n2\. Checklist persists in Forge Storage\./);
  const normalized = idx.normalizeJiraIssue({ key: 'CD-T1', fields: { summary: 'S', description: doc, status: { name: 'To Do' } } });
  assert.equal(normalized.description.split('\n').length, 3);
});

test('commentBodyAdf filters blank lines and builds an ADF doc', () => {
  const adf = idx.commentBodyAdf('Line one\n\nLine two');
  assert.equal(adf.type, 'doc');
  assert.equal(adf.version, 1);
  assert.equal(adf.content.length, 2);
  assert.equal(adf.content[0].type, 'paragraph');
  assert.equal(adf.content[0].content[0].text, 'Line one');
  assert.equal(adf.content[1].content[0].text, 'Line two');
});

test('normalizeJiraIssue ignores ContextLens own posted brief comment', () => {
  const briefBody = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'ContextLens brief' }] }] };
  const humanBody = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'We decided to keep this simple.' }] }] };
  const normalized = idx.normalizeJiraIssue({
    key: 'CD-1',
    fields: {
      summary: 'S',
      description: null,
      status: { name: 'To Do' },
      comment: {
        comments: [
          { author: { displayName: 'ContextLens for Jira' }, body: briefBody },
          { author: { displayName: 'Qiushuo Geng' }, body: humanBody },
        ],
      },
    },
  });
  assert.equal(normalized.comments.length, 1);
  assert.equal(normalized.comments[0].author, 'Qiushuo Geng');
});

test('commentBodyAdf turns the brief into heading and checkbox bullets', () => {
  const adf = idx.commentBodyAdf('*ContextLens brief*\nSummary: A short summary\nAcceptance criteria:\n- [ ] First check\n- [x] Done check');
  assert.equal(adf.content[0].type, 'heading');
  assert.equal(adf.content[0].content[0].text, 'ContextLens brief');
  const list = adf.content.find((node) => node.type === 'bulletList');
  assert.ok(list);
  assert.equal(list.content.length, 2);
  assert.equal(list.content[0].content[0].content[0].text, '☐ First check');
  assert.equal(list.content[1].content[0].content[0].text, '☑ Done check');
});

test('normalizeJiraIssue parses ADF description/comments and defaults missing fields', () => {
  const issue = {
    key: 'X-1',
    fields: {
      summary: 'A summary',
      description: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Desc body' }] }],
      },
      comment: {
        comments: [
          {
            author: { displayName: 'A' },
            created: '2026-01-01T00:00:00Z',
            body: {
              type: 'doc',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Comment body' }] }],
            },
          },
        ],
      },
      labels: ['beta'],
    },
  };
  const norm = idx.normalizeJiraIssue(issue);
  assert.equal(norm.key, 'X-1');
  assert.equal(norm.description, 'Desc body');
  assert.equal(norm.comments.length, 1);
  assert.equal(norm.comments[0].author, 'A');
  assert.equal(norm.comments[0].body, 'Comment body');
  assert.deepEqual(norm.labels, ['beta']);
  assert.equal(norm.assignee, null);
  assert.equal(norm.reporter, 'Unknown');
  assert.equal(norm.linkedPages.length, 0);
});

test('getIssueContext returns a structured brief in offline fallback mode', async () => {
  const brief = await idx.getIssueContext({ issueKey: 'API-412' });

  assert.equal(brief.issueKey, 'API-412');
  assert.equal(brief.fallback, true); // offline: bundled sample issue, not live Jira
  assert.ok(Array.isArray(brief.acceptanceCriteria));
  assert.ok(brief.acceptanceCriteria.length >= 3);
  for (const criterion of brief.acceptanceCriteria) {
    assert.ok(['explicit', 'candidate'].includes(criterion.source));
    assert.ok(criterion.text.length > 0);
  }
  assert.ok(Array.isArray(brief.gaps));
  assert.ok(Array.isArray(brief.subtaskSuggestions));
  for (const subtask of brief.subtaskSuggestions) {
    assert.ok(subtask.id.startsWith('subtask-'));
    assert.ok(subtask.fromCriterion.startsWith('ac-'));
  }
  assert.ok(brief.twg && brief.twg.reserved === true); // TWG stub, no network call
});

test('draftAcceptanceCriteria handler separates explicit, candidate and gaps', async () => {
  const draft = await idx.draftAcceptanceCriteria({ issueKey: 'API-412' });
  assert.equal(draft.issueKey, 'API-412');
  assert.ok(draft.explicit.length >= 3);
  assert.ok(Array.isArray(draft.candidates));
  assert.ok(Array.isArray(draft.gaps));
  assert.ok(Array.isArray(draft.subtaskSuggestions));
});

test('suggestSubtasks handler returns one subtask per explicit criterion', async () => {
  const result = await idx.suggestSubtasks({ issueKey: 'API-412' });
  assert.equal(result.issueKey, 'API-412');
  assert.ok(result.subtaskSuggestions.length >= 3);
});

test('toggleCriterion persists checked state through the offline memory store', async () => {
  const on = await idx.toggleCriterion({
    issueKey: 'API-412',
    criterionId: 'ac-persist-1',
    checked: true,
  });
  assert.deepEqual(on, { issueKey: 'API-412', criterionId: 'ac-persist-1', checked: true });

  const off = await idx.toggleCriterion({
    issueKey: 'API-412',
    criterionId: 'ac-persist-1',
    checked: false,
  });
  assert.deepEqual(off, { issueKey: 'API-412', criterionId: 'ac-persist-1', checked: false });

  await assert.rejects(
    () => idx.toggleCriterion({ issueKey: '', criterionId: '', checked: true }),
    /issueKey and criterionId are required/,
  );
});

test('postBriefComment prepares a comment but does NOT post in offline mode', async () => {
  const result = await idx.postBriefComment({ issueKey: 'API-412' });
  assert.equal(result.posted, false);
  assert.match(result.reason, /Forge API unavailable/);
  assert.ok(result.comment && result.comment.length > 20);
  assert.match(result.comment, /Acceptance criteria/);
});

test('manifest.yml keys and scopes match the exported handlers', () => {
  const manifest = fs.readFileSync(path.join(__dirname, '..', '..', 'manifest.yml'), 'utf8');

  const actionKeys = [
    'get-issue-context',
    'draft-acceptance-criteria',
    'suggest-subtasks',
    'post-brief-comment',
  ];
  for (const key of actionKeys) {
    assert.ok(manifest.includes(key), `manifest missing action key ${key}`);
  }

  const functionKeys = [
    'issue-panel-resolver',
    'ctx-get-issue',
    'ctx-draft-ac',
    'ctx-subtasks',
    'ctx-comment',
  ];
  for (const key of functionKeys) {
    assert.ok(manifest.includes(key), `manifest missing function key ${key}`);
  }

  assert.ok(manifest.includes('read:jira-work'));
  assert.ok(manifest.includes('write:jira-work'));
  assert.ok(manifest.includes('storage:app'), 'storage:app scope is required by @forge/kvs');

  // `forge register` replaces the placeholder with a real Forge app ARI.
  // Accept the deployable real ARI, but never an unregistered placeholder.
  assert.ok(!manifest.includes('ARI:YOUR_APP_ID_REPLACE_AFTER_FORGE_REGISTER'));
  assert.match(manifest, /id:\s*['"]?ari:cloud:ecosystem::app\/[0-9a-f-]{36}['"]?/i);
});

test('Custom UI uses the Forge runtime bridge injected into the browser', () => {
  const frontend = fs.readFileSync(path.join(__dirname, '..', '..', 'static', 'frontend', 'app.js'), 'utf8');
  assert.ok(frontend.includes('globalThis.__bridge'), 'frontend must use the injected Forge bridge');
  assert.ok(frontend.includes("callBridge('invoke'"), 'frontend must call the resolver through Forge invoke');
  assert.ok(!/require\(['"]@forge\/bridge['"]\)/.test(frontend), 'raw browser code must not call Node require');
  assert.ok(frontend.includes('Confirm: post brief comment'), 'posting a Jira comment must require a second explicit confirmation click');
  assert.ok(frontend.includes('if (!currentBrief || currentBrief.fallback)'), 'sample fallback data must never be posted as a real Jira comment');
});

test('package.json declares the Forge KVS SDK', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  assert.ok(pkg.dependencies['@forge/kvs'], 'package.json dependencies must include @forge/kvs');
});
