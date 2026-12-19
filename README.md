# ContextLens for Jira

**Turn a Jira issue into a review-ready context brief.** ContextLens is an Atlassian Forge app that reads an issue and its comments, then shows a concise summary, explicit acceptance-criteria checklist, proposed subtasks, recorded decisions, related work placeholders, and open gaps or risks — directly inside the Jira issue view.

- **Category:** Apps for Software Teams (Codegeist 2026)
- **Bonus target:** Best app with Atlassian MCP
- **Platform:** Atlassian Forge, Node.js 22 runtime, Jira Cloud
- **Status:** Registered, deployed to production, and installed on a live Jira demo site. Verified end-to-end against a real Jira issue, including persistent checklists and a two-step-confirmed ADF comment.

## Try it / install link

Generated from the Atlassian Developer Console distribution settings for the production app:

<https://developer.atlassian.com/console/install/0d3931a0-2395-4fa2-bf46-9fcab4489cc9?signature=AYABeGxalpFH8xoqGbIyjEnBIbcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB2poWkYxXDfs3J2%2BguB7TDQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBG2PEJAh5O7U62pFAIBEIA7Gzt%2FTZ3%2FqYhV3CJOyq4XB%2B%2Ff3SYQtjIw8eo0DarFETXa5fLn8b2%2F7j7X5kTLVyeTSymAvjc%2Bd%2F0SPLcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH9aAaSNXPOyXQJAflkIJ5dAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMNClGL4BTDyJ2Qlp%2FAgEQgDtQIFSwXgw8UWXG%2FCY0I7CPGYF4JNmzSbiQbMxl0NHT0cc3yw1Caz%2Ba1G7dXKuD3iExSphiabU8ACnAiwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAYfhY3%2FuW0WzEmTRC3Sq5NAAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxD473dhpFZFNgY5skCARCAO41b82dGR%2BSXDN4cMA62wYs7CYfsuIoeecCkKdpOJM%2BVqyzzGSGcaNyzOkGazBaf2WveWHzZzJM5uzJ%2FAgAAAAAMAAAQAAAAAAAAAAAAAAAAAESfTYVpBZhtHhN9WNQaRm3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKN6nqmNEceLggHrxoHGG9fBQYMjwYKrpLayZCQ73ddNr1IgCDnEA4xlq%2FcAwfJg62Kd9%2BErLzKB5z%2BeUHcVfzL1lw%3D&product=jira>

The Atlassian Developer Console also shows the current installation link under **Distribution**.

## What it does

1. **Context summary** — issue key, status, and a concise restatement of the request.
2. **Recorded decisions** — explicit `Decision:` lines from the description plus decision-like statements in human comments, with author/provenance; questions and hedged proposals are excluded.
3. **Acceptance criteria checklist** — explicit criteria found in the issue; missing criteria are clearly labelled as proposed gaps, not confirmed requirements. Check state persists per issue through Forge Key-Value Storage.
4. **Suggested subtasks** — each proposal cites the criterion it came from (`ac-1`, `ac-2`, …).
5. **Related work & knowledge placeholders** — deterministic placeholders for not-yet-wired Confluence/Teamwork Graph links (honestly marked, not claimed as live).
6. **Gaps & risks** — unassigned issue, missing criteria, etc., with provenance.
7. **Post brief comment to issue** — requires **two explicit clicks**: the first arms confirmation, the second posts. The fallback sample brief is never posted. Comments are native ADF (heading + checkbox bullets), and ContextLens ignores its own posted comments on later runs to avoid duplicating checklist items.

The core engine is deterministic and offline-testable. In this build it does not call an external LLM.

## Live verification (2026-12-20)

- **Deployment:** Forge app `ari:cloud:ecosystem::app/0d3931a0-2395-4fa2-bf46-9fcab4489cc9` (`ContextLens for Jira`, Developer Space `46ff1af2-a228-4583-8f46-e9f7acd8cb88`), production environment, Forge app version **3.7.0** (eligible for Runs on Atlassian). Latest production deployment succeeded with `forge lint` reporting **No issues found**.
- **Installed on demo site:** `one-atlas-x1j6k.atlassian.net`, product Jira, production environment.
- **Live Jira issue:** `CD-1` — “Ship ContextLens brief panel for Jira issues” in the `ContextLens Demo` project.
- **Observed in the real Jira issue panel:**
  - issue summary/status loaded from Jira via the Forge product fetch API (not fallback);
  - the Decision line in the Jira description rendered under **Recorded decisions** with provenance “Issue description”;
  - the ADF `orderedList` in the Jira description parsed into four explicit acceptance criteria (we fixed a real integration bug where flattening ADF list items collapsed the criteria into one paragraph);
  - a checklist item remained checked after a full panel reload, confirming Forge KV persistence (`storage:app` scope required a major version bump to v3);
  - first click on **Post brief comment** changed the button to **Confirm: post brief comment** and posted nothing; second click posted a native ADF comment under the app identity, shown in Jira Activity with heading and checkbox bullets;
  - after posting, reloading the panel still showed only four criteria (ContextLens ignores its own generated comment).
- **Distribution:** Sharing configured with company, support contact, privacy-policy URL and terms URL; real installation link generated by Atlassian.
- **Published policies:** [PRIVACY.md](PRIVACY.md) and [TERMS.md](TERMS.md).

## Architecture

- **Forge manifest (`manifest.yml`)** — `jira:issuePanel` Custom UI module, resolver functions/actions, `rovo:mcp` tools, `rovo:skill`, and `rovo:agent` declarations. App ID is the real registered ARI.
- **Resolver layer (`src/index.js`)** — reads the issue via `api.asApp().requestJira(route\`/rest/api/3/issue/${key}\`)`; converts ADF to newline-preserving plain text; resolves issue context from the resolver context; reads/saves settings and checklist via `@forge/kvs`; posts ADF comments; falls back to bundled sample data only when offline/unreachable and marks `fallback: true`.
- **Core engine (`src/core/contextEngine.js`)** — pure CommonJS, no Forge dependency. Normalizes issue text, extracts criteria/decisions/subtasks/gaps deterministically.
- **Custom UI (`static/frontend/`)** — plain browser JS/CSS with no build step; uses the Forge-injected `globalThis.__bridge.callBridge('invoke', …)` transport (equivalent to `@forge/bridge`'s invoke helper) and shows the bundled sample only outside Forge.
- **Related-work layer (`src/core/twgClient.js`)** — reserved, flagged Teamwork Graph stub; makes no network call.

## Repository layout

```
.
├── manifest.yml
├── package.json
├── LICENSE
├── .env.example
├── PRIVACY.md
├── TERMS.md
├── skills/issue-briefing/SKILL.md
├── src/
│   ├── index.js
│   ├── core/
│   │   ├── contextEngine.js
│   │   ├── twgClient.js
│   │   ├── mockData.js
│   │   ├── sampleBrief.json
│   │   └── __tests__/contextEngine.test.js
│   └── __tests__/index.contract.test.js
└── static/frontend/
    ├── index.html
    ├── app.js
    └── styles.css
```

## Run tests locally

Requires Node.js 22.x (tested with v22.23.4) and npm 10.x:

```bash
npm install --no-audit --no-fund
npm run check
npm test
```

Latest result: **33 tests / 33 pass / 0 fail** (21 engine + 12 contract, latest run 2026-12-20). Tests run entirely offline without an Atlassian site, Forge runtime or API key. They cover: deterministic extraction/decisions/gaps, resolver fallback shapes, manifest/AI declarations, real ARI shape, ADF ordered-list preservation, description-decision precision, self-comment filtering, `@forge/kvs` dependency, two-step comment confirmation, and ADF comment formatting.

## Deploy to your own Atlassian site (reproducible)

Requires Atlassian Cloud developer account and Forge CLI 16.x with Node ^22.23.4.

```bash
npm install --no-audit --no-fund
forge login
forge lint
forge deploy --environment production --non-interactive
forge install --site <your-site>.atlassian.net --product Jira --environment production --confirm-scopes --non-interactive
```

For scopes changes, `forge deploy --approve MAJOR_VERSION_RULE` then `forge install --upgrade --site ... --product Jira --environment production --confirm-scopes --non-interactive`. To distribute to other sites, configure Developer Console → Distribution → Sharing (company, support contact, Privacy policy URL, Terms of service URL), select Jira, and generate the installation link.

## Honest limits and future work

- The Teamwork Graph client and linked Confluence content are reserved placeholders; no live Confluence/TWG fetch is implemented.
- Rovo MCP tools, skill and agent are declared in the manifest; only the Jira issue-panel flow and comment posting were end-to-end verified in the live site. Do not claim verified Rovo/MCP runtime behavior or a Marketplace listing.
- No external LLM/AI refinement is called by the core engine. Extraction is rule-based and deterministic; multilingual or unusual Jira layouts may need tuning.
- No Atlassian Marketplace listing has been created.
- The signed installation link is generated by Atlassian and may be rotated in Developer Console.

## License

MIT — see `LICENSE`. Original work by Qiushuo Geng. Third-party dependencies retain their own licenses.