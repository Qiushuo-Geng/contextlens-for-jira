'use strict';

// ContextLens Custom UI entry.
// Forge Custom UI injects `globalThis.__bridge.callBridge`. This is the
// browser-side transport used by the official @forge/bridge `invoke` helper.
// Opened directly for preview (or served outside Forge), `invoke` stays null
// and the bundled sample brief is used as a clearly-labelled fallback.

let invoke = null;
if (
  typeof globalThis !== 'undefined' &&
  globalThis.__bridge &&
  typeof globalThis.__bridge.callBridge === 'function'
) {
  const callBridge = (command, payload) => globalThis.__bridge.callBridge(command, payload);
  invoke = async function invokeForge(functionKey, payload) {
    if (typeof functionKey !== 'string') {
      throw new Error('functionKey must be a string');
    }
    return await callBridge('invoke', { functionKey, payload });
  };
}

const SAMPLE_BRIEF = {
  "issueKey": "API-412",
  "status": "In Progress",
  "assignee": "Mina Chen",
  "reporter": "Omar Haddad",
  "labels": [
    "api",
    "reliability",
    "v2"
  ],
  "summary": "Add rate limiting to public API v2",
  "tldr": "Add rate limiting to public API v2 — Public API v2 currently allows unlimited requests. Add a per-IP rate limit of 100 requests/minute and return a 429 response with a Retry-After header. 429 is returned with a Retry-After header when the limit is exceeded Current quota usage is…",
  "decisions": [
    {
      "text": "Decision: we will use a token-bucket implementation keyed by client IP.",
      "author": "Mina Chen",
      "created": "2026-12-01T09:15:00Z"
    },
    {
      "text": "Agreed with Omar that 429 + Retry-After is the required behavior.",
      "author": "Mina Chen",
      "created": "2026-12-01T09:15:00Z"
    }
  ],
  "acceptanceCriteria": [
    {
      "id": "ac-1",
      "source": "explicit",
      "location": "description",
      "text": "429 is returned with a Retry-After header when the limit is exceeded",
      "status": "unknown"
    },
    {
      "id": "ac-2",
      "source": "explicit",
      "location": "description",
      "text": "Current quota usage is exposed in the response metadata",
      "status": "unknown"
    },
    {
      "id": "ac-3",
      "source": "explicit",
      "location": "description",
      "text": "Existing sessions survive throttling",
      "status": "unknown"
    },
    {
      "id": "ac-candidate-1",
      "source": "candidate",
      "text": "Add a per-IP rate limit of 100 requests/minute and return a 429 response with a Retry-After header",
      "status": "unknown"
    }
  ],
  "subtaskSuggestions": [
    {
      "id": "subtask-1",
      "title": "429 is returned with a Retry-After header when the limit is exceeded",
      "fromCriterion": "ac-1",
      "fromCriterionText": "429 is returned with a Retry-After header when the limit is exceeded"
    },
    {
      "id": "subtask-2",
      "title": "Current quota usage is exposed in the response metadata",
      "fromCriterion": "ac-2",
      "fromCriterionText": "Current quota usage is exposed in the response metadata"
    },
    {
      "id": "subtask-3",
      "title": "Existing sessions survive throttling",
      "fromCriterion": "ac-3",
      "fromCriterionText": "Existing sessions survive throttling"
    }
  ],
  "contextCards": {
    "linkedIssues": [
      {
        "key": "API-380",
        "summary": "API v2 authentication flow",
        "status": "Done"
      },
      {
        "key": "API-399",
        "summary": "API gateway observability",
        "status": "In Progress"
      }
    ],
    "linkedPages": [
      {
        "title": "API v2 design notes",
        "url": "/wiki/api-v2-design"
      }
    ]
  },
  "gaps": [
    {
      "code": "OVERDUE",
      "severity": "block",
      "message": "Due date 2026-12-10 is already overdue."
    }
  ],
  "generatedAt": "2026-12-19T06:57:15.832Z",
  "fallback": true,
  "fallbackReason": "Bundled sample issue — live Jira API was not reached."
};

const root = document.getElementById('contextlens-app');
let currentBrief = null;
let settings = { includeCandidates: true, includeDecisions: true };
let postConfirmArmed = false;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function statusBadge(status) {
  return el('span', 'cl-badge status-' + String(status).replace(/\s+/g, '-'), status || 'Unknown');
}

function sourceBadge(source) {
  return el('span', 'cl-badge ' + source, source === 'candidate' ? 'Candidate' : 'Explicit');
}

function statusPill(status) {
  return el('span', 'cl-badge ' + status, status);
}

function visibleCriteria(brief) {
  return brief.acceptanceCriteria.filter((c) => settings.includeCandidates || c.source === 'explicit');
}

function render() {
  const brief = currentBrief;
  root.replaceChildren();

  const header = el('div', 'cl-card cl-header');
  header.appendChild(el('span', 'cl-key', brief.issueKey));
  header.appendChild(statusBadge(brief.status));
  (brief.labels || []).forEach((label) => header.appendChild(el('span', 'cl-badge info', label)));
  header.appendChild(el('div', 'cl-summary', brief.summary));
  root.appendChild(header);

  const tldrCard = el('div', 'cl-card');
  tldrCard.appendChild(el('h2', null, 'Context summary'));
  tldrCard.appendChild(el('p', 'cl-tldr', brief.tldr));
  root.appendChild(tldrCard);

  if (settings.includeDecisions && brief.decisions && brief.decisions.length) {
    const decCard = el('div', 'cl-card');
    decCard.appendChild(el('h2', null, 'Recorded decisions'));
    const ul = el('ul', 'cl-list');
    brief.decisions.forEach((d) => {
      const li = el('li');
      li.appendChild(el('div', 'cl-ac-text', d.text));
      const when = d.created ? new Date(d.created).toLocaleDateString() : '';
      li.appendChild(el('div', 'cl-meta', d.author + ' · ' + when));
      ul.appendChild(li);
    });
    decCard.appendChild(ul);
    root.appendChild(decCard);
  }

  const acCard = el('div', 'cl-card');
  acCard.appendChild(el('h2', null, 'Acceptance criteria'));
  const acList = el('ul', 'cl-list');
  visibleCriteria(brief).forEach((criterion) => {
    const li = el('li');
    const row = el('div', 'cl-ac-row');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = Boolean(criterion.checked);
    checkbox.addEventListener('change', () => onToggleCriterion(brief.issueKey, criterion, checkbox.checked));
    row.appendChild(checkbox);
    row.appendChild(el('span', 'cl-ac-text', criterion.text));
    li.appendChild(row);
    const meta = el('div', 'cl-ac-meta');
    meta.appendChild(sourceBadge(criterion.source));
    if (criterion.location) {
      meta.appendChild(el('span', 'cl-badge info', criterion.location === 'comment' ? 'Comment' : 'Description'));
    }
    meta.appendChild(statusPill(criterion.status));
    li.appendChild(meta);
    acList.appendChild(li);
  });
  acCard.appendChild(acList);
  root.appendChild(acCard);

  if (brief.subtaskSuggestions && brief.subtaskSuggestions.length) {
    const subCard = el('div', 'cl-card');
    subCard.appendChild(el('h2', null, 'Suggested subtasks'));
    const subList = el('ul', 'cl-list');
    brief.subtaskSuggestions.forEach((subtask) => {
      const li = el('li');
      li.appendChild(el('div', 'cl-ac-text', subtask.title));
      li.appendChild(el('div', 'cl-meta', 'Derived from ' + subtask.fromCriterion));
      subList.appendChild(li);
    });
    subCard.appendChild(subList);
    root.appendChild(subCard);
  }

  const ctxCard = el('div', 'cl-card');
  ctxCard.appendChild(el('h2', null, 'Related work & knowledge'));
  const ctxList = el('ul', 'cl-list');
  (brief.contextCards.linkedIssues || []).forEach((issue) => {
    const li = el('li');
    const row = el('div', 'cl-ac-row');
    row.appendChild(el('span', 'cl-key', issue.key));
    row.appendChild(statusBadge(issue.status));
    li.appendChild(row);
    li.appendChild(el('div', 'cl-meta', issue.summary));
    ctxList.appendChild(li);
  });
  (brief.contextCards.linkedPages || []).forEach((page) => {
    const li = el('li');
    const link = el('a', 'cl-link', page.title);
    link.href = page.url || '#';
    link.target = '_blank';
    li.appendChild(link);
    ctxList.appendChild(li);
  });
  ctxCard.appendChild(ctxList);
  root.appendChild(ctxCard);

  if (brief.gaps && brief.gaps.length) {
    const gapCard = el('div', 'cl-card');
    gapCard.appendChild(el('h2', null, 'Gaps & risks'));
    const gapList = el('ul', 'cl-list');
    brief.gaps.forEach((gap) => {
      const li = el('li', 'cl-gap');
      li.appendChild(el('span', 'cl-badge ' + gap.severity, gap.severity));
      li.appendChild(el('span', null, gap.message));
      gapList.appendChild(li);
    });
    gapCard.appendChild(gapList);
    root.appendChild(gapCard);
  }

  const settingsCard = el('div', 'cl-card');
  settingsCard.appendChild(el('h2', null, 'Settings'));

  const candRow = el('div', 'cl-ac-row');
  const candBox = document.createElement('input');
  candBox.type = 'checkbox';
  candBox.checked = settings.includeCandidates;
  candBox.addEventListener('change', () => onToggleSetting('includeCandidates', candBox.checked));
  candRow.appendChild(candBox);
  candRow.appendChild(el('span', 'cl-ac-text', 'Show candidate criteria'));
  settingsCard.appendChild(candRow);

  const decRow = el('div', 'cl-ac-row');
  const decBox = document.createElement('input');
  decBox.type = 'checkbox';
  decBox.checked = settings.includeDecisions;
  decBox.addEventListener('change', () => onToggleSetting('includeDecisions', decBox.checked));
  decRow.appendChild(decBox);
  decRow.appendChild(el('span', 'cl-ac-text', 'Show recorded decisions'));
  settingsCard.appendChild(decRow);

  const postBtn = el(
    'button',
    'cl-post-btn',
    postConfirmArmed ? 'Confirm: post brief comment' : 'Post brief comment to issue',
  );
  postBtn.addEventListener('click', onPostComment);
  settingsCard.appendChild(postBtn);

  const statusNote = el('div', 'cl-meta', '');
  statusNote.id = 'cl-status-note';
  settingsCard.appendChild(statusNote);

  root.appendChild(settingsCard);

  if (brief.fallback) {
    const reason = brief.fallbackReason ? ': ' + brief.fallbackReason : '';
    root.appendChild(el('div', 'cl-note', 'Showing bundled sample data (live Jira API was not reached)' + reason + '.'));
  }
}

function setStatusNote(message) {
  const note = document.getElementById('cl-status-note');
  if (note) note.textContent = message;
}

async function onToggleCriterion(issueKey, criterion, checked) {
  criterion.checked = checked;
  if (invoke) {
    try {
      await invoke('toggleCriterion', { issueKey, criterionId: criterion.id, checked });
    } catch (_err) {
      // Keep local state when the resolver is unreachable.
    }
  }
  render();
}

async function onToggleSetting(key, checked) {
  settings = { ...settings, [key]: checked };
  if (invoke) {
    try {
      await invoke('saveSettings', { settings });
    } catch (_err) {
      // Keep local state when the resolver is unreachable.
    }
  }
  render();
}

async function onPostComment() {
  if (!invoke) {
    setStatusNote('Offline mode: comment prepared locally, not posted to Jira.');
    return;
  }

  if (!postConfirmArmed) {
    postConfirmArmed = true;
    render();
    setStatusNote('Review the brief above. Click the confirmation button to post; nothing has been posted yet.');
    return;
  }

  postConfirmArmed = false;
  render();

  if (!currentBrief || currentBrief.fallback) {
    setStatusNote('Comment not posted: live Jira data is unavailable, so the sample brief was not posted.');
    return;
  }

  try {
    const result = await invoke('postBriefComment', { issueKey: currentBrief.issueKey });
    setStatusNote(result.posted ? 'Brief comment posted to the issue.' : 'Comment not posted: ' + (result.reason || ''));
  } catch (err) {
    setStatusNote('Post failed: ' + String(err));
  }
}

async function loadSettings() {
  if (!invoke) return;
  try {
    settings = await invoke('getSettings', {});
  } catch (_err) {
    // Keep defaults.
  }
}

async function init() {
  await loadSettings();
  if (invoke) {
    try {
      currentBrief = await invoke('getIssueContext', {});
    } catch (err) {
      currentBrief = Object.assign({}, SAMPLE_BRIEF, { fallback: true, fallbackReason: String(err) });
    }
  } else {
    currentBrief = SAMPLE_BRIEF;
  }
  render();
}

init();
