'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  analyzeIssue,
  draftAcceptanceCriteria,
  buildBriefComment,
  extractExplicitCriterion,
  extractDecisions,
  buildSubtaskSuggestions,
} = require('../contextEngine');
const { sampleIssue } = require('../mockData');

const EMPTY_ISSUE = {
  key: 'TST-1',
  summary: '',
  description: '',
  status: 'Open',
  assignee: null,
  reporter: 'Someone',
  labels: [],
  dueDate: null,
  comments: [],
  linkedIssues: [],
  linkedPages: [],
};

test('extractExplicitCriterion recognizes checkbox, AC prefix, numbered and bullet formats', () => {
  assert.deepEqual(extractExplicitCriterion('- [ ] Keep sessions alive'), {
    text: 'Keep sessions alive',
    checked: false,
  });
  assert.deepEqual(extractExplicitCriterion('- [x] Quota header present'), {
    text: 'Quota header present',
    checked: true,
  });
  assert.equal(extractExplicitCriterion('AC: Return 429 on limit').text, 'Return 429 on limit');
  assert.equal(extractExplicitCriterion('1. Retry-After header').text, 'Retry-After header');
  assert.equal(extractExplicitCriterion('- Bullet criterion here').text, 'Bullet criterion here');
  assert.equal(extractExplicitCriterion('* Star criterion here').text, 'Star criterion here');
  assert.equal(extractExplicitCriterion('• Dot criterion here').text, 'Dot criterion here');
  assert.equal(extractExplicitCriterion('Just a discussion line'), null);
});

test('analyzeIssue produces a structured brief for the sample issue', () => {
  const brief = analyzeIssue(sampleIssue);

  assert.equal(brief.issueKey, 'API-412');
  assert.equal(brief.status, 'In Progress');
  assert.ok(brief.tldr.length > 0);
  assert.ok(brief.acceptanceCriteria.length >= 3);

  const explicit = brief.acceptanceCriteria.filter((c) => c.source === 'explicit');
  assert.ok(explicit.length >= 3, 'checkbox AC lines should be extracted explicitly');

  assert.ok(brief.decisions.length >= 1);
  for (const decision of brief.decisions) {
    assert.ok(decision.author);
    assert.ok(decision.text);
  }

  assert.equal(brief.contextCards.linkedIssues.length, 2);
  assert.equal(brief.contextCards.linkedPages.length, 1);

  const gapCodes = brief.gaps.map((g) => g.code);
  assert.ok(gapCodes.includes('OVERDUE'));

  assert.ok(brief.subtaskSuggestions.length >= 3);
  for (const subtask of brief.subtaskSuggestions) {
    assert.ok(subtask.id.startsWith('subtask-'));
    assert.ok(subtask.fromCriterion.startsWith('ac-'));
  }
});

test('draftAcceptanceCriteria separates explicit, candidates and subtasks', () => {
  const draft = draftAcceptanceCriteria(sampleIssue);
  assert.equal(draft.issueKey, 'API-412');
  assert.ok(draft.explicit.length >= 3);
  assert.ok(Array.isArray(draft.candidates));
  assert.ok(draft.subtaskSuggestions.length >= 3);
  assert.ok(Array.isArray(draft.gaps));
});

test('extractDecisions ignores questions and hedging proposals', () => {
  const comments = [
    {
      author: 'A',
      created: '2026-12-01T00:00:00Z',
      body: 'Should we log blocked clients?\nWe decided to keep the first release simple.\nCould we retry once on failure?',
    },
  ];
  const decisions = extractDecisions(comments);
  assert.equal(decisions.length, 1);
  assert.match(decisions[0].text, /decided/);
});

test('analyzeIssue handles an empty issue without throwing', () => {
  const brief = analyzeIssue(EMPTY_ISSUE);

  assert.equal(brief.issueKey, 'TST-1');
  const gapCodes = brief.gaps.map((g) => g.code);
  assert.ok(gapCodes.includes('NO_AC'));
  assert.ok(gapCodes.includes('NO_LINKED_DOC'));
  assert.ok(gapCodes.includes('NO_ASSIGNEE'));
  assert.equal(brief.decisions.length, 0);
  assert.equal(brief.subtaskSuggestions.length, 0);
});

test('analyzeIssue tolerates null/undefined description and comments', () => {
  const brief = analyzeIssue({
    key: 'TST-2',
    summary: 'No description field',
    description: null,
    status: 'To Do',
    assignee: null,
    reporter: null,
    labels: undefined,
    dueDate: undefined,
    comments: undefined,
    linkedIssues: undefined,
    linkedPages: undefined,
  });
  assert.equal(brief.issueKey, 'TST-2');
  assert.deepEqual(brief.labels, []);
  assert.equal(brief.contextCards.linkedIssues.length, 0);
});

test('analyzeIssue truncates a very long description in the TL;DR', () => {
  const longDescription = 'Validate every input field on the form. '.repeat(60);
  const brief = analyzeIssue({ ...EMPTY_ISSUE, key: 'TST-3', description: longDescription });
  assert.ok(brief.tldr.length <= 280);
  assert.ok(brief.tldr.endsWith('…'));
});

test('settings can hide candidate criteria and decisions', () => {
  const withCandidates = analyzeIssue(sampleIssue, { includeCandidates: true, includeDecisions: true });
  const withoutCandidates = analyzeIssue(sampleIssue, { includeCandidates: false, includeDecisions: false });

  assert.ok(withCandidates.acceptanceCriteria.some((c) => c.source === 'candidate'));
  assert.equal(withoutCandidates.acceptanceCriteria.some((c) => c.source === 'candidate'), false);
  assert.equal(withoutCandidates.decisions.length, 0);
});

test('explicit Decision line in the description is recorded without misclassifying acceptance criteria', () => {
  const brief = analyzeIssue({
    ...EMPTY_ISSUE,
    key: 'TST-DEC',
    description: 'Acceptance criteria:\n1. Missing criteria are flagged as proposals, not as confirmed requirements.\n2. Show a brief.\n\nDecision: use a deterministic rule-based engine with no external LLM calls.',
  });
  assert.equal(brief.decisions.length, 1);
  assert.equal(brief.decisions[0].author, 'Issue description');
  assert.match(brief.decisions[0].text, /deterministic rule-based engine/);
});

test('buildBriefComment summarizes criteria, decisions and gaps', () => {
  const brief = analyzeIssue(sampleIssue);
  const comment = buildBriefComment(brief);
  assert.match(comment, /ContextLens brief/);
  assert.match(comment, /Acceptance criteria/);
  assert.match(comment, /Open gaps/);
  assert.ok(comment.split('\n').length >= 5);
});

test('explicit criteria are de-duplicated by normalized text', () => {
  const issue = {
    ...EMPTY_ISSUE,
    key: 'TST-4',
    description: '- [ ] Retry-After header\n- [ ] Retry-After header',
    comments: [],
  };
  const brief = analyzeIssue(issue);
  const explicit = brief.acceptanceCriteria.filter((c) => c.source === 'explicit');
  assert.equal(explicit.length, 1);
});

test('buildSubtaskSuggestions maps one subtask per explicit criterion', () => {
  const criteria = [
    { id: 'ac-1', source: 'explicit', text: 'First criterion' },
    { id: 'ac-2', source: 'candidate', text: 'Candidate criterion' },
  ];
  const subtasks = buildSubtaskSuggestions(criteria);
  assert.equal(subtasks.length, 1);
  assert.equal(subtasks[0].fromCriterion, 'ac-1');
});

test('AC written only in comments is still extracted as explicit', () => {
  const brief = analyzeIssue({
    ...EMPTY_ISSUE,
    key: 'TST-5',
    summary: 'Comment-only AC',
    description: 'Team will discuss scope in the comments.',
    comments: [
      {
        author: 'M',
        created: '2026-12-01T00:00:00Z',
        body: '- [ ] Retry-After header is returned on 429',
      },
    ],
  });
  const explicit = brief.acceptanceCriteria.filter((c) => c.source === 'explicit');
  assert.equal(explicit.length, 1);
  assert.match(explicit[0].text, /Retry-After/);
  assert.ok(brief.subtaskSuggestions.length === 1);
});

test('AC headings and background prose are not promoted to explicit or candidate AC', () => {
  const brief = analyzeIssue({
    ...EMPTY_ISSUE,
    key: 'TST-6',
    summary: 'Noise filtering',
    description: 'Acceptance criteria:\nPublic API v2 currently allows unlimited requests.',
    comments: [],
  });
  assert.equal(brief.acceptanceCriteria.length, 0);
  assert.ok(brief.gaps.some((g) => g.code === 'NO_AC'));
});

test('the same criterion repeated in description and comment is deduplicated', () => {
  const brief = analyzeIssue({
    ...EMPTY_ISSUE,
    key: 'TST-7',
    description: '- [ ] Quota usage is exposed in metadata',
    comments: [
      { author: 'M', created: '2026-12-01T00:00:00Z', body: '- Quota usage is exposed in metadata' },
    ],
  });
  const explicit = brief.acceptanceCriteria.filter((c) => c.source === 'explicit');
  assert.equal(explicit.length, 1);
  assert.equal(brief.subtaskSuggestions.length, 1);
});

test('a very long single AC line does not crash and keeps its text', () => {
  const longLine = 'Validate every field on the checkout form including email, phone, postal code, country, tax number and coupon code. '.repeat(10);
  const brief = analyzeIssue({
    ...EMPTY_ISSUE,
    key: 'TST-8',
    description: longLine,
  });
  assert.ok(brief.acceptanceCriteria.length >= 1);
  assert.ok(brief.acceptanceCriteria[0].text.length > 100);
});

test('explicit criteria keep a description/comment provenance tag', () => {
  const brief = analyzeIssue({
    ...EMPTY_ISSUE,
    key: 'TST-9',
    description: '- [ ] Quota usage is exposed in metadata',
    comments: [
      { author: 'M', created: '2026-12-01T00:00:00Z', body: '- [ ] Retry-After header is returned on 429' },
    ],
  });
  const byText = Object.fromEntries(brief.acceptanceCriteria.map((c) => [c.text, c]));
  assert.equal(byText['Quota usage is exposed in metadata'].location, 'description');
  assert.equal(byText['Retry-After header is returned on 429'].location, 'comment');
});

test('subtask suggestions carry the source criterion text for a self-contained brief', () => {
  const brief = analyzeIssue({
    ...EMPTY_ISSUE,
    key: 'TST-10',
    description: '- [ ] Sessions survive throttling',
  });
  assert.equal(brief.subtaskSuggestions.length, 1);
  assert.equal(brief.subtaskSuggestions[0].fromCriterionText, 'Sessions survive throttling');
});
