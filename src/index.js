/**
 * ContextLens for Jira — Forge resolver and MCP action handlers.
 *
 * Runtime layout:
 *  - `issuePanelResolver` backs the `jira:issuePanel` module in manifest.yml.
 *  - `rovo:action` handlers are exposed through the `rovo:mcp` module and the
 *    `rovo:agent` / `rovo:skill` modules.
 *
 * Live Jira data is read through the Forge product fetch API. If the API is
 * unavailable (local preview, offline demo) the resolver falls back to the
 * bundled sample issue so the panel and tools remain demonstrable.
 */

'use strict';

const {
  analyzeIssue,
  draftAcceptanceCriteria,
  buildBriefComment,
} = require('./core/contextEngine');
const { sampleIssue } = require('./core/mockData');
const { queryRelatedGoals } = require('./core/twgClient');

// ---------------------------------------------------------------------------
// Optional Forge platform dependencies. They are present inside the Forge
// runtime; requiring them defensively keeps this file loadable under plain
// Node for tests and offline checks.
// ---------------------------------------------------------------------------

let api = null;
let apiRoute = null;
let Resolver = null;
let storage = null;

try {
  const forgeApi = require('@forge/api');
  // `__forge_fetch__` is injected only inside the Forge runtime. Under plain
  // Node (tests/offline demo) keep the API null so callers use local fallback.
  api = typeof global.__forge_fetch__ === 'function' ? forgeApi : null;
  apiRoute = forgeApi.route || null;
} catch (_err) {
  api = null;
  apiRoute = null;
}

try {
  const forgeKvs = require('@forge/kvs');
  storage = typeof global.__forge_fetch__ === 'function'
    ? (forgeKvs.kvs || forgeKvs.default || null)
    : null;
} catch (_err) {
  storage = null;
}

try {
  Resolver = require('@forge/resolver').default;
} catch (_err) {
  Resolver = null;
}

// In-memory fallback when Forge Storage is unavailable (local tests/demo).
const memoryStore = new Map();

async function storageGet(key) {
  if (storage) return storage.get(key);
  return memoryStore.get(key);
}

async function storageSet(key, value) {
  if (storage) return storage.set(key, value);
  memoryStore.set(key, value);
  return value;
}

const DEFAULT_SETTINGS = {
  includeCandidates: true,
  includeDecisions: true,
  autoPostComment: false,
};

// ---------------------------------------------------------------------------
// Jira normalization
// ---------------------------------------------------------------------------

/**
 * Convert an Atlassian Document Format (ADF) doc to plain text.
 *
 * Block boundaries are significant: Jira represents an acceptance-criteria
 * list as orderedList/listItem, so flattening all text nodes with spaces would
 * turn "Acceptance criteria:\n1. ...\n2. ..." into a single paragraph that the
 * deterministic criteria extractor cannot recognize. Preserve paragraphs,
 * headings, list prefixes, hard breaks and task items instead.
 */
function adfToPlainText(doc) {
  if (!doc) return '';
  if (typeof doc === 'string') return doc;

  function render(node, prefix = '') {
    if (!node || typeof node !== 'object') return '';
    switch (node.type) {
      case 'text':
        return node.text || '';
      case 'hardBreak':
        return '\n';
      case 'paragraph':
      case 'heading': {
        const inline = (node.content || []).map((child) => render(child)).join('');
        return (prefix + inline).replace(/[ \t]+$/m, '') + '\n';
      }
      case 'listItem': {
        const children = node.content || [];
        return children
          .map((child, index) => {
            const rendered = render(child, prefix);
            return index === 0 ? rendered : rendered;
          })
          .join('');
      }
      case 'orderedList':
        return (node.content || [])
          .map((item, index) => render(item, `${index + 1}. `))
          .join('');
      case 'bulletList':
        return (node.content || []).map((item) => render(item, '- ')).join('');
      case 'taskList':
        return (node.content || []).map((item) => render(item)).join('');
      case 'taskItem': {
        const checked = node.attrs && node.attrs.state === 'DONE';
        const marker = `- [${checked ? 'x' : ' '}] `;
        return (node.content || [])
          .map((child, index) => render(child, index === 0 ? marker : ''))
          .join('');
      }
      case 'codeBlock':
        return (node.content || []).map((child) => render(child)).join('') + '\n';
      case 'blockquote':
        return (node.content || []).map((child) => render(child)).join('') + '\n';
      case 'rule':
        return '\n';
      case 'mention':
        return (node.attrs && (node.attrs.text || node.attrs.displayName)) || '';
      case 'emoji':
        return (node.attrs && (node.attrs.text || node.attrs.shortName)) || '';
      case 'inlineCard':
        return (node.attrs && node.attrs.url) || '';
      default: {
        const inner = Array.isArray(node.content)
          ? node.content.map((child) => render(child)).join('')
          : '';
        if (node.type === 'doc') return inner;
        return inner;
      }
    }
  }

  return render(doc)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Normalize a Jira v3 issue payload into the shape consumed by the engine.
 */
function normalizeJiraIssue(issue) {
  const fields = issue.fields || {};
  const rawComments = (fields.comment && fields.comment.comments) || [];
  // Ignore briefs posted by ContextLens itself. Otherwise the checklist in a
  // posted comment would be re-ingested as new explicit criteria on the next
  // panel load and would keep multiplying subtasks and criterion ids.
  const comments = rawComments.filter((comment) => {
    const author = (comment.author && comment.author.displayName) || '';
    const body = adfToPlainText(comment.body).trim();
    return author !== 'ContextLens for Jira' && !/^ContextLens brief\b/i.test(body);
  });

  const linkedIssues = (fields.issuelinks || [])
    .map((link) => {
      const linked = link.inwardIssue || link.outwardIssue;
      if (!linked) return null;
      return {
        key: linked.key,
        summary: (linked.fields && linked.fields.summary) || '',
        status: (linked.fields && linked.fields.status && linked.fields.status.name) || 'Unknown',
      };
    })
    .filter(Boolean);

  return {
    key: issue.key,
    summary: fields.summary || '',
    description: adfToPlainText(fields.description),
    status: (fields.status && fields.status.name) || 'Unknown',
    assignee: (fields.assignee && fields.assignee.displayName) || null,
    reporter: (fields.reporter && fields.reporter.displayName) || 'Unknown',
    labels: fields.labels || [],
    dueDate: fields.duedate || null,
    comments: comments.map((comment) => ({
      author: (comment.author && comment.author.displayName) || 'Unknown',
      created: comment.created || null,
      body: adfToPlainText(comment.body),
    })),
    linkedIssues,
    // Linked Confluence pages are resolved by the Confluence/Teamwork Graph
    // integration when enabled; not part of the issue REST payload.
    linkedPages: [],
  };
}

/**
 * Fetch the live issue from Jira, or fall back to the bundled sample.
 */
async function resolveIssue(issueKey) {
  if (api) {
    try {
      const res = await api
        .asApp()
        .requestJira(apiRoute`/rest/api/3/issue/${issueKey || sampleIssue.key}`, {
          headers: { Accept: 'application/json' },
        });
      if (res.ok) {
        const issue = await res.json();
        return normalizeJiraIssue(issue);
      }
      const detail = await res.text();
      console.error(`ContextLens: Jira API responded ${res.status} for ${issueKey}: ${String(detail).slice(0, 300)}`);
      return { ...sampleIssue, key: issueKey || sampleIssue.key, fallback: true, error: `Jira API responded ${res.status}` };
    } catch (err) {
      console.error(`ContextLens: Jira API request failed for ${issueKey}: ${err && err.message}`);
      return { ...sampleIssue, key: issueKey || sampleIssue.key, fallback: true, error: err && err.message };
    }
  }
  return { ...sampleIssue, key: issueKey || sampleIssue.key, fallback: true };
}

/**
 * Build a readable ADF comment body from the deterministic brief text.
 * Plain lines remain paragraphs; a "*Title*" line becomes a heading and
 * "- [ ]"/"- [x]"/"- " checklist lines become a real Jira bullet list with
 * checkbox glyphs so the comment does not display raw Markdown punctuation.
 */
function commentBodyAdf(text) {
  const lines = String(text)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const content = [];
  let bullets = [];

  const flushBullets = () => {
    if (!bullets.length) return;
    content.push({ type: 'bulletList', content: bullets });
    bullets = [];
  };

  for (const line of lines) {
    const title = line.match(/^\*([^*]+)\*$/);
    if (title) {
      flushBullets();
      content.push({ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: title[1].trim() }] });
      continue;
    }

    const bullet = line.match(/^-\s+(?:\[([ xX])\]\s*)?(.+)$/);
    if (bullet) {
      const checked = bullet[1] !== undefined && bullet[1].toLowerCase() === 'x';
      const checkbox = bullet[1] !== undefined ? (checked ? '☑ ' : '☐ ') : '';
      bullets.push({
        type: 'listItem',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: checkbox + bullet[2] }] }],
      });
      continue;
    }

    flushBullets();
    content.push({ type: 'paragraph', content: [{ type: 'text', text: line }] });
  }
  flushBullets();

  return { type: 'doc', version: 1, content };
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

async function getSettings() {
  const saved = (await storageGet('settings:default')) || {};
  return { ...DEFAULT_SETTINGS, ...saved };
}

async function saveSettings(payload) {
  const incoming = (payload && payload.settings) || payload || {};
  const next = { ...DEFAULT_SETTINGS, ...incoming };
  await storageSet('settings:default', next);
  return next;
}

// ---------------------------------------------------------------------------
// Core handlers
// ---------------------------------------------------------------------------

async function buildBrief(issueKey, context) {
  const settings = await getSettings();
  const issue = await resolveIssue(
    issueKey || (context && context.extension && context.extension.issue && context.extension.issue.key),
  );
  const brief = analyzeIssue(issue, settings);

  const persisted = (await storageGet(`checklist:${brief.issueKey}`)) || { checked: [] };
  brief.acceptanceCriteria = brief.acceptanceCriteria.map((criterion) => ({
    ...criterion,
    checked: persisted.checked.includes(criterion.id),
  }));

  // Teamwork Graph is a reserved stub in this build.
  brief.twg = await queryRelatedGoals(brief.issueKey);
  brief.fallback = Boolean(issue.fallback);
  if (issue.error) brief.fallbackReason = issue.error;
  return brief;
}

async function getIssueContextHandler(payload, context) {
  return buildBrief(payload && payload.issueKey, context);
}

async function draftAcceptanceCriteriaHandler(payload) {
  const settings = await getSettings();
  const issue = await resolveIssue(payload && payload.issueKey);
  return draftAcceptanceCriteria(issue, settings);
}

async function suggestSubtasksHandler(payload) {
  const brief = await buildBrief(payload && payload.issueKey, null);
  return { issueKey: brief.issueKey, subtaskSuggestions: brief.subtaskSuggestions };
}

async function toggleCriterionHandler(payload) {
  const { issueKey, criterionId, checked } = payload || {};
  if (!issueKey || !criterionId) throw new Error('issueKey and criterionId are required');
  const persisted = (await storageGet(`checklist:${issueKey}`)) || { checked: [] };
  const set = new Set(persisted.checked);
  if (checked) set.add(criterionId);
  else set.delete(criterionId);
  await storageSet(`checklist:${issueKey}`, { checked: [...set] });
  return { issueKey, criterionId, checked: Boolean(checked) };
}

async function postBriefCommentHandler(payload) {
  const brief = await buildBrief(payload && payload.issueKey, null);
  const commentText = buildBriefComment(brief);

  if (!api) {
    // Offline / local mode: return the prepared comment without posting.
    return { posted: false, reason: 'Forge API unavailable in this runtime', comment: commentText };
  }

  try {
    const res = await api
      .asApp()
      .requestJira(apiRoute`/rest/api/3/issue/${brief.issueKey}/comment`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: commentBodyAdf(commentText) }),
      });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Failed to post comment: ${res.status} ${text}`);
    }
    return { posted: true, issueKey: brief.issueKey, comment: commentText };
  } catch (err) {
    // Offline runtime or transport failure: keep the prepared comment and mark
    // it as not posted. Never claim a comment was sent when the API failed.
    return { posted: false, reason: `Forge API unavailable: ${err && err.message}`, comment: commentText };
  }
}

// ---------------------------------------------------------------------------
// Resolver definitions (Jira issue panel)
// ---------------------------------------------------------------------------

let issuePanelResolver = null;
if (Resolver) {
  issuePanelResolver = new Resolver();
  issuePanelResolver.define('getIssueContext', ({ payload, context }) => getIssueContextHandler(payload, context));
  issuePanelResolver.define('draftAcceptanceCriteria', ({ payload }) => draftAcceptanceCriteriaHandler(payload));
  issuePanelResolver.define('suggestSubtasks', ({ payload }) => suggestSubtasksHandler(payload));
  issuePanelResolver.define('toggleCriterion', ({ payload }) => toggleCriterionHandler(payload));
  issuePanelResolver.define('postBriefComment', ({ payload }) => postBriefCommentHandler(payload));
  issuePanelResolver.define('getSettings', () => getSettings());
  issuePanelResolver.define('saveSettings', ({ payload }) => saveSettings(payload));
}

// ---------------------------------------------------------------------------
// MCP / agent action handlers (rovo:action modules in manifest.yml)
// ---------------------------------------------------------------------------

async function getIssueContext(actionInputs) {
  const inputs = (actionInputs && actionInputs.inputs) || actionInputs || {};
  return getIssueContextHandler(inputs, null);
}

async function draftAcceptanceCriteriaAction(actionInputs) {
  const inputs = (actionInputs && actionInputs.inputs) || actionInputs || {};
  return draftAcceptanceCriteriaHandler(inputs);
}

async function suggestSubtasks(actionInputs) {
  const inputs = (actionInputs && actionInputs.inputs) || actionInputs || {};
  return suggestSubtasksHandler(inputs);
}

async function postBriefComment(actionInputs) {
  const inputs = (actionInputs && actionInputs.inputs) || actionInputs || {};
  return postBriefCommentHandler(inputs);
}

module.exports = {
  // Resolver entry used by the jira:issuePanel module.
  // @forge/resolver exposes getDefinitions() (plural); older drafts used
  // getDefinition(). Guard both so the module stays loadable off-runtime.
  resolverHandler: issuePanelResolver
    ? issuePanelResolver.getDefinitions()
    : () => ({}),
  // Action entries referenced from manifest.yml function modules.
  getIssueContext,
  draftAcceptanceCriteria: draftAcceptanceCriteriaAction,
  suggestSubtasks,
  postBriefComment,
  // Local/resolver-registered action used by the panel UI.
  toggleCriterion: toggleCriterionHandler,
  // Exported for tests and reuse.
  normalizeJiraIssue,
  adfToPlainText,
  commentBodyAdf,
  getSettings,
  saveSettings,
};
