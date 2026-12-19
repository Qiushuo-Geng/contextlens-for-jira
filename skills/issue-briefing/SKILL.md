---
name: issue-briefing
description: Build a complete Jira issue brief — summary, acceptance criteria, related work, recorded decisions and open gaps — before triage, handoff or code review.
allowed-tools: get-issue-context draft-acceptance-criteria suggest-subtasks
---

# Issue briefing skill

Use this skill when a user asks to summarize, triage, prepare for handoff,
or review a Jira issue, or when an agent needs the full context behind an
issue before proposing work.

## Workflow

1. Call `get-issue-context` with the issue key. It returns:
   - `tldr`: plain-language summary of the issue background.
   - `decisions`: conclusions recorded in comment threads.
   - `acceptanceCriteria`: explicit criteria plus candidate proposals, each with
     an `unknown` / `met` status and an `explicit` / `candidate` source.
   - `subtaskSuggestions`: one proposed subtask per explicit criterion.
   - `gaps`: open issues such as missing assignee, missing AC, no linked doc,
     overdue date, blocked status, or a long thread without a decision.
2. If the acceptance criteria look thin, call `draft-acceptance-criteria` to
   get the explicit and candidate criteria in a draft form suitable for pasting
   back into the issue.
3. If the issue needs to be broken down, call `suggest-subtasks` and present
   the proposed subtasks; do not create them without user confirmation.
4. In your response:
   - Lead with the summary, then decisions, then criteria status.
   - Surface every gap with its severity (`info`, `warn`, `block`).
   - Mark candidate criteria as proposals that need confirmation.
   - Never claim a criterion is met unless the tool reports `met`.

## Edge cases

- If the tool returns a `fallback` flag, state that the brief was generated
  from bundled sample data because the live issue could not be reached.
- If no explicit acceptance criteria exist, say so explicitly and offer the
  candidate criteria as a starting draft.
- Do not post comments or create subtasks on the issue unless the user asks.
