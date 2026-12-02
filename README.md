# ServiceNow ITSM Automation Rules

![CI](https://github.com/gowthamip0439-stack/servicenow-itsm-automation-rules/actions/workflows/ci.yml/badge.svg)

Tested, data-driven logic for four ITSM automations that most ServiceNow teams build and maintain: incident priority, incident assignment, change risk and approval path, and business-hours SLA calculation. The logic is plain JavaScript with unit tests; the `servicenow/` folder shows how it is wired into a Business Rule and a UI Action, and `docs/atf-test-plan.md` lists the matching ATF tests.

> Representative portfolio project. Synthetic data only; no employer or client code or configuration. Built with AI-assisted development.

## Business problem

Routing and risk logic often ends up hard-coded across many Business Rules. Changes need a deployment, nobody can explain why a ticket went to a team, and upgrades break untested scripts. This project keeps the rules in data, returns an explanation with every decision, and covers the logic with tests that run in CI.

## Components

| Module | What it does | ServiceNow equivalent |
|---|---|---|
| `src/priority.js` | Impact x Urgency to Priority, validated input | Priority Lookup Rules (`dl_u_priority`) |
| `src/assignment.js` | Ordered, data-driven assignment rules with CI support-group and default fallback, plus a decision trace | Assignment Data Lookup / custom rule table + before Business Rule |
| `src/changeRisk.js` | Weighted risk factors (CI criticality, outage, backout plan, test evidence, recent failures, blackout overlap) to risk level and approval path | Risk Conditions / Change Risk Assessment + approval policy |
| `src/sla.js` | Business-hours due date, pause handling, elapsed %, breach stage, holidays | SLA Definition + schedule (`cmn_schedule`) |

## Architecture

```mermaid
flowchart LR
  U[Agent submits incident / change] --> BR[Before Business Rule / UI Action]
  BR --> SI[Script Includes: ITSMAssignment, ChangeRiskAssessor]
  T[(Rule table maintained by process owners)] --> SI
  S[(Schedules and blackout windows)] --> SI
  SI --> R[Field values + work note explaining the decision]
  subgraph Repo
    L[src/*.js logic] --> UT[node --test in GitHub Actions]
  end
  L -. same logic .-> SI
```

## Quick start

```bash
git clone https://github.com/gowthamip0439-stack/servicenow-itsm-automation-rules.git
cd servicenow-itsm-automation-rules
npm test       # 10 tests, no dependencies
npm run demo
```

## Sample output

```
Priority 2x1 -> 2 - High
Assignment -> { assignment_group: 'Network Operations', source: 'rule', trace: [ 'matched rule "Network outages" (order 100)' ] }
Change risk -> { score: 70, risk: 'High', approval: 'CAB + Change Manager',
  reasons: [ 'Affects a most-critical CI (+25)', 'Requires a service outage (+20)', 'Planned window overlaps a blackout window (+25)' ] }
SLA (8 business hours, paused while awaiting caller) -> { due: '2026-12-07T16:00:00.000Z', elapsedMinutes: 240, pausedMinutes: 120, percentage: 50, stage: 'in_progress' }
```

## Configuration

Assignment rules live in [data/assignment_rules.json](data/assignment_rules.json) (in the instance: a table). `validateRules` rejects rules with no conditions, duplicate order numbers, or no group, and the demo exits non-zero if the configuration is invalid.

## Error handling and testing

- Invalid impact/urgency, invalid dates, and end-before-start are rejected with clear messages.
- The SLA calculator guards against schedules with no working time.
- Unit tests cover the full priority matrix, rule order and fallbacks, every change approval path, weekends, holidays, and pauses.
- `docs/atf-test-plan.md` lists the instance-side ATF tests for the Business Rule and UI Action.

## Security considerations

- The Business Rule runs `before` and never calls `current.update()`.
- The UI Action is limited to the `itil` role and to changes in the New state.
- No instance names, users, or credentials are stored here.

## Limitations

- SLA math treats times as wall-clock UTC; the instance version uses the schedule's time zone.
- Risk weights are illustrative and should be calibrated against an organisation's change failure history.

## License

MIT
