#!/usr/bin/env node
'use strict';
// Prints sample decisions for each rule set using synthetic records.
const rules = require('../data/assignment_rules.json');
const { calculatePriority } = require('./priority');
const { assignIncident, validateRules } = require('./assignment');
const { assessRisk } = require('./changeRisk');
const { evaluateSla } = require('./sla');

const ruleErrors = validateRules(rules);
if (ruleErrors.length) {
  console.error('Rule configuration errors:\n- ' + ruleErrors.join('\n- '));
  process.exit(1);
}

console.log('Priority 2x1 ->', calculatePriority(2, 1).label);

const inc = { category: 'network', short_description: 'VPN drops every 10 minutes', location: 'DAL-02' };
console.log('Assignment ->', assignIncident(inc, rules));

console.log('Change risk ->', assessRisk(
  { type: 'normal', start_date: '2026-12-31T22:00:00Z', end_date: '2027-01-01T02:00:00Z', outage_required: true,
    ci_business_criticality: '1 - most critical', backout_plan: 'Restore snapshot', test_evidence: true },
  { blackouts: [{ start: '2026-12-31T00:00:00Z', end: '2027-01-02T00:00:00Z', name: 'Year-end freeze' }] }
));

const sla = evaluateSla({ start: new Date('2026-12-04T15:00:00Z'), targetMinutes: 8 * 60, now: new Date('2026-12-07T12:00:00Z'),
  pauses: [{ start: new Date('2026-12-04T16:00:00Z'), end: new Date('2026-12-07T09:00:00Z') }] });
console.log('SLA (8 business hours, paused while awaiting caller) ->', { ...sla, due: sla.due.toISOString() });
