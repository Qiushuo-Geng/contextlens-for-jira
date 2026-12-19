# Privacy Policy — ContextLens for Jira

**Effective date:** December 20, 2026

**Developer:** Qiushuo Geng (solo developer)

**Contact:** qiushuogeng@gmail.com

ContextLens for Jira (“ContextLens”, “the app”) is an Atlassian Forge app that prepares a context brief for a Jira issue: summary, acceptance criteria, possible subtasks, decisions, related work, and open gaps. This policy explains what the app does with data.

## Data the app accesses

When a user opens the issue panel or invokes a ContextLens action, the app reads the requested Jira issue and its comments on that Atlassian site using the `read:jira-work` scope. The data is used only on the user’s behalf to generate and display the brief. If the user explicitly requests it, the app can post a summary comment back to the same Jira issue using the `write:jira-work` scope. The app does not create or modify other Jira content for the workflow.

The app may store checklist state and user-interface settings in the site’s Forge Storage so the panel can restore them. The app is hosted on Atlassian’s Forge platform. It does not send Jira data to a server operated by the developer, does not sell or rent data, and does not use data for advertising or profiling. It includes no developer-operated analytics or tracking.

## How data is used and shared

Jira data is processed only by the Forge runtime to provide the context-brief features requested by the user. Atlassian processes data as the underlying cloud platform under Atlassian’s own privacy terms and security controls. The developer does not disclose customer data to third parties except as required by applicable law or necessary to operate the Atlassian platform.

## Retention and deletion

Jira content is retained in the customer’s Atlassian site under the customer’s controls. We do not maintain a separate copy. Any checklist or settings held in Forge Storage can be removed by clearing the panel state or by uninstalling the app; site administrators control the installation. For privacy questions or deletion requests, contact qiushuogeng@gmail.com.

## Security

The app uses Atlassian Forge’s hosting and identity model, requests only the Jira scopes needed for the features above, and does not embed API keys or credentials. No method of transmission or storage is completely secure, so the app is provided without a guarantee of absolute security.

## Children

ContextLens is a workplace Jira app and is not directed to children under 16.

## Changes

We may update this policy as the app evolves. The effective date above will change, and a current version will remain in this repository.

## Contact

Questions about this policy: **qiushuogeng@gmail.com**.
