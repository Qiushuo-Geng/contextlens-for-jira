/**
 * Teamwork Graph client — reserved integration point.
 *
 * NOTE: This module is a structured stub. It does NOT call the live Teamwork
 * Graph API in this build. The resolver returns an empty result with a
 * `reserved` flag so the panel / MCP tool can show the integration shape.
 *
 * To wire the live integration later:
 *   1. Read the Teamwork Graph API reference and obtain the required scopes.
 *   2. Replace `queryRelatedGoals` with an authenticated `api.asApp().requestGraph(...)`
 *      (or equivalent) call returning goals/decisions linked to the issue.
 *   3. Map the response into the same `{ goals, decisions, reserved }` shape.
 */

'use strict';

/**
 * Query Teamwork Graph for goals and decisions related to an issue.
 * @param {string} issueKey
 * @returns {Promise<{goals: Array, decisions: Array, reserved: boolean}>}
 */
async function queryRelatedGoals(issueKey) {
  if (!issueKey) {
    throw new TypeError('queryRelatedGoals expects an issue key');
  }
  // Reserved stub: no network call is made.
  return {
    issueKey,
    goals: [],
    decisions: [],
    reserved: true,
    note: 'Teamwork Graph integration is reserved; no live graph data is returned in this build.',
  };
}

module.exports = {
  queryRelatedGoals,
};
