/**
 * Bundled sample issue used for local preview, tests and the offline
 * demo. The live resolver falls back to this snapshot when the Jira REST
 * API is unreachable, so the app stays demonstrable outside a Forge site.
 */

'use strict';

const sampleIssue = {
  key: 'API-412',
  summary: 'Add rate limiting to public API v2',
  description: [
    'Public API v2 currently allows unlimited requests.',
    'Add a per-IP rate limit of 100 requests/minute and return a 429 response with a Retry-After header.',
    'Acceptance criteria:',
    '- [ ] 429 is returned with a Retry-After header when the limit is exceeded',
    '- [ ] Current quota usage is exposed in the response metadata',
    '- [ ] Existing sessions survive throttling',
  ].join('\n'),
  status: 'In Progress',
  assignee: 'Mina Chen',
  reporter: 'Omar Haddad',
  labels: ['api', 'reliability', 'v2'],
  dueDate: '2026-12-10',
  comments: [
    {
      author: 'Mina Chen',
      created: '2026-12-01T09:15:00Z',
      body:
        'Decision: we will use a token-bucket implementation keyed by client IP.\nAgreed with Omar that 429 + Retry-After is the required behavior.',
    },
    {
      author: 'Omar Haddad',
      created: '2026-12-05T14:40:00Z',
      body:
        'Should we also track blocked clients in an audit log?\nI think the quota usage in response metadata is done.',
    },
    {
      author: 'Priya Nair',
      created: '2026-12-08T11:05:00Z',
      body:
        'Concurrency: keep existing sessions alive when a client is throttled.\nBlocked clients must receive a clear error code.',
    },
    {
      author: 'Mina Chen',
      created: '2026-12-11T16:20:00Z',
      body: 'Rate limit window and 429 handling are complete and verified.',
    },
    {
      author: 'Omar Haddad',
      created: '2026-12-12T10:02:00Z',
      body: 'What about burst allowance for first-time clients?',
    },
  ],
  linkedIssues: [
    { key: 'API-380', summary: 'API v2 authentication flow', status: 'Done' },
    { key: 'API-399', summary: 'API gateway observability', status: 'In Progress' },
  ],
  linkedPages: [{ title: 'API v2 design notes', url: '/wiki/api-v2-design' }],
};

module.exports = { sampleIssue };
