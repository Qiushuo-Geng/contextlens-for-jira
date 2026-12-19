/**
 * ContextLens core engine — pure, SDK-free logic.
 *
 * The engine takes a normalized issue object and returns a structured
 * "brief": summary, acceptance criteria checklist, subtask suggestions,
 * context cards, decisions and gaps/risks. It has no dependency on the
 * Forge runtime so it can be unit-tested locally and reused in the offline
 * browser demo.
 *
 * Input issue shape (normalized from Jira REST or mock data):
 * {
 *   key: string,
 *   summary: string,
 *   description: string,
 *   status: string,
 *   assignee: string | null,
 *   reporter: string,
 *   labels: string[],
 *   dueDate: string | null,            // ISO date
 *   comments: [{ author: string, created: string, body: string }],
 *   linkedIssues: [{ key: string, summary: string, status: string }],
 *   linkedPages: [{ title: string, url: string }]
 * }
 *
 * Options:
 * {
 *   includeCandidates: boolean,  // include engine-proposed candidate AC (default true)
 *   includeDecisions: boolean,   // include recorded decisions (default true)
 * }
 */

'use strict';

const ACTION_VERBS = [
  'add', 'support', 'return', 'limit', 'prevent', 'display', 'integrate',
  'validate', 'enforce', 'show', 'expose', 'handle', 'track', 'notify',
  'require', 'block', 'rate-limit', 'retry', 'keep', 'survive', 'surface',
  'record', 'send', 'return', 'reject', 'allow', 'retain',
];

const DECISION_PATTERN = /\b(decided|decision|decide|agree|agreed|conclusion|concluded|resolve|resolved|approve|approved|confirmed|accept|alignment|aligned)\b/i;
const QUESTION_PATTERN = /\?$/;
const HEDGING_PATTERN = /\b(should|would|could|might|can we|shall we|proposal|question)\b/i;
const DONE_PATTERN = /\b(done|completed|complete|finished|shipped|verified|delivered)\b/i;
const AC_HEADING_PATTERN = /^(acceptance criteria|acceptance criterion|ac|acceptance criteria:)\s*$/i;

const TLDR_LIMIT = 280;

/**
 * Split a free-text body into non-empty, trimmed lines.
 */
function splitLines(body) {
  if (!body) return [];
  return String(body)
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/**
 * Detect whether a line states an explicit acceptance criterion.
 * Returns { text, checked } or null.
 *
 * Supported formats:
 *   - [ ] / - [x] checkbox
 *   - bullet: "-", "*", "•"
 *   - "AC: ..." / "Acceptance criteria: ..."
 *   - numbered: "1. ...", "1) ..."
 */
function extractExplicitCriterion(line) {
  const text = line;

  const checkbox = text.match(/^-\s*\[(x|X| )\]\s*(.+)$/);
  if (checkbox) {
    return { text: cleanCriterionText(checkbox[2]), checked: checkbox[1].toLowerCase() === 'x' };
  }

  const acPrefix = text.match(/^(AC|Acceptance criteria|Acceptance Criterion)s?:\s*(.+)$/i);
  if (acPrefix) {
    return { text: cleanCriterionText(acPrefix[2]), checked: false };
  }

  const numbered = text.match(/^\d+[.)]\s*(.+)$/);
  if (numbered) {
    return { text: cleanCriterionText(numbered[1]), checked: false };
  }

  const bullet = text.match(/^[-*•]\s+(.+)$/);
  if (bullet) {
    return { text: cleanCriterionText(bullet[1]), checked: false };
  }

  return null;
}

/**
 * Normalize criterion text: strip trailing list punctuation and stray
 * markup, collapse whitespace.
 */
function cleanCriterionText(text) {
  return String(text)
    .replace(/^["'“”]|["'“”]$/g, '')
    .replace(/[.;,:]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Build candidate acceptance criteria from descriptive lines that look
 * like verifiable work items. Explicit AC lines and headings are skipped.
 */
function buildCandidateCriteria(description) {
  if (!description) return [];
  return splitLines(description)
    .filter((line) => !AC_HEADING_PATTERN.test(line))
    .filter((line) => !extractExplicitCriterion(line))
    // Candidate AC should read as an imperative work item: the line starts
    // with an action verb, rather than a background/observation sentence.
    .filter((line) => ACTION_VERBS.some((verb) => new RegExp(`^\\b${verb}`, 'i').test(line)))
    .map((line) => ({ text: cleanCriterionText(line), checked: false }));
}

/**
 * Clean free text for the TL;DR: strip checkbox markers and AC headings,
 * collapse whitespace/newlines into a single space.
 */
function cleanForSummary(text) {
  if (!text) return '';
  return splitLines(text)
    .filter((line) => !AC_HEADING_PATTERN.test(line))
    .map((line) => line.replace(/^-\s*\[[ xX]\]\s*/, ''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Decide the status of an extracted criterion from comments.
 */
function inferCriterionStatus(criterionText, comments) {
  const haystack = comments
    .map((c) => c.body || '')
    .join(' ')
    .toLowerCase();
  const probe = criterionText.toLowerCase().slice(0, 24);
  if (probe && haystack.includes(probe) && DONE_PATTERN.test(haystack)) {
    return 'met';
  }
  return 'unknown';
}

/**
 * Pull explicit decisions out of comment threads. Questions and hedging
 * suggestions are excluded so a decision is an agreed conclusion, not a
 * proposal or open question.
 */
function extractDecisions(comments) {
  const decisions = [];
  for (const comment of comments || []) {
    const lines = splitLines(comment.body);
    for (const line of lines) {
      const isQuestion = QUESTION_PATTERN.test(line) || HEDGING_PATTERN.test(line);
      if (DECISION_PATTERN.test(line) && !isQuestion) {
        decisions.push({
          text: line,
          author: comment.author || 'Unknown',
          created: comment.created || null,
        });
      }
    }
  }
  return decisions;
}

/**
 * Pull only explicitly labelled decisions from the issue description.
 * Unlike comment threads, a spec may contain acceptance criteria that mention
 * "confirmed requirements" or similar; those are requirements, not decisions.
 * Requiring a leading label avoids recording such lines as decisions.
 */
function extractDescriptionDecisions(description) {
  if (!description) return [];
  const decisions = [];
  for (const line of splitLines(description)) {
    const match = line.match(/^(?:[-*•]\s*)?(?:decision|decided|conclusion|resolved|agreed|approved)\s*[:\-]\s*(.+)$/i);
    if (match && !QUESTION_PATTERN.test(line) && !HEDGING_PATTERN.test(line)) {
      decisions.push({
        text: line,
        author: 'Issue description',
        created: null,
      });
    }
  }
  return decisions;
}

/**
 * Suggest one subtask per explicit acceptance criterion.
 */
function buildSubtaskSuggestions(criteria) {
  return criteria
    .filter((c) => c.source === 'explicit')
    .map((criterion, index) => ({
      id: `subtask-${index + 1}`,
      title: criterion.text,
      fromCriterion: criterion.id,
      fromCriterionText: criterion.text,
    }));
}

/**
 * Compute structured gaps and risks from the issue snapshot.
 */
function computeGaps(issue, criteria, decisions) {
  const gaps = [];

  if (!issue.assignee) {
    gaps.push({ code: 'NO_ASSIGNEE', severity: 'warn', message: 'No assignee is assigned to this issue.' });
  }

  const explicitCount = criteria.filter((c) => c.source === 'explicit').length;
  if (explicitCount === 0) {
    gaps.push({ code: 'NO_AC', severity: 'warn', message: 'No explicit acceptance criteria were found in description or comments.' });
  }

  if (!issue.linkedPages || issue.linkedPages.length === 0) {
    gaps.push({ code: 'NO_LINKED_DOC', severity: 'info', message: 'No linked Confluence page is attached to this issue.' });
  }

  if (issue.dueDate) {
    const due = new Date(issue.dueDate);
    if (!Number.isNaN(due.getTime()) && due < new Date()) {
      gaps.push({ code: 'OVERDUE', severity: 'block', message: `Due date ${issue.dueDate} is already overdue.` });
    }
  }

  const watchStatuses = ['Blocked', 'Waiting', 'On Hold', 'Blocked by'];
  if (issue.status && watchStatuses.some((s) => issue.status.toLowerCase().includes(s.toLowerCase()))) {
    gaps.push({ code: 'BLOCKED_STATUS', severity: 'block', message: `Issue status is "${issue.status}" — needs an unblock decision.` });
  }

  if ((issue.comments || []).length >= 5 && decisions.length === 0) {
    gaps.push({ code: 'LONG_THREAD_NO_DECISION', severity: 'warn', message: 'Long discussion thread without a recorded decision.' });
  }

  return gaps;
}

/**
 * Assemble the full issue brief.
 * @param {object} issue normalized issue snapshot
 * @param {object} [options] { includeCandidates, includeDecisions }
 * @returns {object} brief for the panel / MCP tool
 */
function analyzeIssue(issue, options) {
  if (!issue || typeof issue !== 'object') {
    throw new TypeError('analyzeIssue expects an issue object');
  }
  const opts = {
    includeCandidates: true,
    includeDecisions: true,
    ...(options || {}),
  };

  const descriptionLines = splitLines(issue.description);
  const commentLines = (issue.comments || []).flatMap((c) => splitLines(c.body));

  // Explicit acceptance criteria from description and comments. Each item
  // keeps a provenance tag (`description` / `comment`) so a reviewer can
  // trace where a criterion came from.
  const descriptionExplicit = descriptionLines
    .map((line) => extractExplicitCriterion(line))
    .filter(Boolean)
    .map((criterion) => ({ ...criterion, location: 'description' }));
  const commentExplicit = commentLines
    .map((line) => extractExplicitCriterion(line))
    .filter(Boolean)
    .map((criterion) => ({ ...criterion, location: 'comment' }));
  const explicit = [...descriptionExplicit, ...commentExplicit].map((criterion, index) => ({
    id: `ac-${index + 1}`,
    source: 'explicit',
    location: criterion.location,
    text: criterion.text,
    status: criterion.checked ? 'met' : inferCriterionStatus(criterion.text, issue.comments || []),
  }));

  // De-duplicate explicit criteria by text.
  const seen = new Set();
  const uniqueExplicit = explicit.filter((c) => {
    const key = c.text.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // Candidate criteria from descriptive lines, de-duplicated against explicit
  // criteria in both directions (containment either way).
  const candidates = opts.includeCandidates
    ? buildCandidateCriteria(issue.description)
        .filter((candidate) =>
          !uniqueExplicit.some(
            (existing) =>
              existing.text.toLowerCase().includes(candidate.text.toLowerCase()) ||
              candidate.text.toLowerCase().includes(existing.text.toLowerCase()),
          ),
        )
        .map((criterion, index) => ({
          id: `ac-candidate-${index + 1}`,
          source: 'candidate',
          text: criterion.text,
          status: 'unknown',
        }))
    : [];

  const criteria = [...uniqueExplicit, ...candidates];
  // Decisions may be recorded in the issue description (e.g. a "Decision:"
  // line in a spec) as well as in comment threads. Description lines require
  // an explicit leading label so acceptance criteria that mention "confirmed"
  // requirements are not misclassified as decisions.
  const descriptionDecisionLines = extractDescriptionDecisions(issue.description);
  const decisions = opts.includeDecisions
    ? [...descriptionDecisionLines, ...extractDecisions(issue.comments)]
    : [];

  const cleanedDescription = cleanForSummary(issue.description);
  const summary = [issue.summary, cleanedDescription].filter(Boolean).join(' — ').trim();
  const tldr = summary.length > TLDR_LIMIT ? `${summary.slice(0, TLDR_LIMIT - 1)}…` : summary;

  return {
    issueKey: issue.key || 'UNKNOWN',
    status: issue.status || 'Unknown',
    assignee: issue.assignee || null,
    reporter: issue.reporter || 'Unknown',
    labels: Array.isArray(issue.labels) ? issue.labels : [],
    summary: issue.summary || '',
    tldr,
    decisions,
    acceptanceCriteria: criteria,
    subtaskSuggestions: buildSubtaskSuggestions(uniqueExplicit),
    contextCards: {
      linkedIssues: issue.linkedIssues || [],
      linkedPages: issue.linkedPages || [],
    },
    gaps: computeGaps(issue, criteria, decisions),
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Produce acceptance-criteria draft text for an issue (MCP tool).
 */
function draftAcceptanceCriteria(issue, options) {
  const brief = analyzeIssue(issue, options);
  return {
    issueKey: brief.issueKey,
    explicit: brief.acceptanceCriteria.filter((c) => c.source === 'explicit'),
    candidates: brief.acceptanceCriteria.filter((c) => c.source === 'candidate'),
    subtaskSuggestions: brief.subtaskSuggestions,
    gaps: brief.gaps,
  };
}

/**
 * Build a plain-text Jira comment body summarizing the brief. Used by the
 * post-brief-comment action. Jira wiki markup is kept minimal and safe.
 */
function buildBriefComment(brief) {
  const lines = ['*ContextLens brief*', '', `Summary: ${brief.tldr}`, ''];

  if (brief.acceptanceCriteria.length) {
    lines.push('Acceptance criteria:');
    brief.acceptanceCriteria.forEach((c) => {
      const box = c.status === 'met' ? 'x' : ' ';
      lines.push(`- [${box}] ${c.text} (${c.source})`);
    });
    lines.push('');
  }

  if (brief.decisions.length) {
    lines.push('Recorded decisions:');
    brief.decisions.forEach((d) => lines.push(`- ${d.text} — ${d.author}`));
    lines.push('');
  }

  if (brief.gaps.length) {
    lines.push('Open gaps:');
    brief.gaps.forEach((g) => lines.push(`- [${g.severity}] ${g.message}`));
  }

  return lines.join('\n').trim();
}

module.exports = {
  analyzeIssue,
  draftAcceptanceCriteria,
  buildBriefComment,
  // Exported for tests / debugging.
  extractExplicitCriterion,
  extractDecisions,
  computeGaps,
  buildSubtaskSuggestions,
};
