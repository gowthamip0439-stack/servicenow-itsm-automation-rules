# ATF test plan (instance-side)

The Node tests in `test/` cover the logic. These Automated Test Framework tests cover the
ServiceNow wiring after the Script Includes and Business Rule are installed.

| # | Test | Steps | Expected |
|---|---|---|---|
| 1 | Network incident routes by rule | Impersonate ITIL user; Open new incident; Set category=network, short description "VPN down"; Submit | assignment_group = Network Operations; work notes contain "matched rule" |
| 2 | Falls back to CI support group | Create incident with category=software and a CI whose support group is set; Submit | assignment_group = CI support group |
| 3 | Existing assignment is not overwritten | Create incident with assignment group set and category unchanged on update | assignment_group unchanged |
| 4 | Priority lookup | Set impact=2, urgency=1 | priority = 2 - High |
| 5 | Change risk High during blackout | Create normal change overlapping a blackout schedule with outage required; click Assess Risk | risk = High; work notes list reasons |
| 6 | Change validation | End date before start date; click Assess Risk | error message shown; risk unchanged |
| 7 | Role check | Impersonate non-ITIL user | Assess Risk button not visible |

Run as a Test Suite in each release, before and after platform upgrades.
