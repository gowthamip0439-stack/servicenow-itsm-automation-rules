'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { calculatePriority } = require('../src/priority');
const { assignIncident, validateRules } = require('../src/assignment');
const { assessRisk } = require('../src/changeRisk');
const { addBusinessMinutes, businessMinutesBetween, evaluateSla, DEFAULT_SCHEDULE } = require('../src/sla');
const rules = require('../data/assignment_rules.json');

test('priority matrix matches the out-of-box lookup', () => {
  const expected = [[1, 2, 3], [2, 3, 4], [3, 4, 5]];
  for (let i = 1; i <= 3; i++) for (let u = 1; u <= 3; u++) assert.equal(calculatePriority(i, u).value, expected[i - 1][u - 1]);
  assert.equal(calculatePriority('1', '1').label, '1 - Critical');
  assert.throws(() => calculatePriority(4, 1), RangeError);
  assert.throws(() => calculatePriority(1, undefined), RangeError);
});

test('assignment: first matching rule wins, in order', () => {
  const r = assignIncident({ category: 'network', short_description: 'Office WiFi down' }, rules);
  assert.equal(r.assignment_group, 'Network Operations');
  assert.equal(r.source, 'rule');
});

test('assignment: keyword and location conditions must all match', () => {
  const r = assignIncident({ category: 'network', short_description: 'Printer jam' }, rules);
  assert.notEqual(r.assignment_group, 'Network Operations');
  const atl = assignIncident({ category: 'hardware', location: 'ATL-01' }, rules);
  assert.equal(atl.assignment_group, 'Desk-side Support - Atlanta');
});

test('assignment: inactive rules are ignored, falls back to CI support group, then default', () => {
  const ci = { name: 'payroll-app-01', sys_class_name: 'cmdb_ci_appl', support_group: 'App Support - Payroll' };
  const r = assignIncident({ category: 'software', ci }, rules);
  assert.equal(r.source, 'ci_support_group');
  assert.equal(r.assignment_group, 'App Support - Payroll');
  const d = assignIncident({ category: 'software' }, rules);
  assert.equal(d.source, 'default');
  assert.ok(d.trace.length > 0);
});

test('rule configuration is validated', () => {
  assert.deepEqual(validateRules(rules), []);
  const errs = validateRules([{ name: 'a', order: 1, conditions: {} }, { name: 'b', order: 1, assignment_group: 'x', conditions: { category: 'x' } }]);
  assert.equal(errs.length, 3);
});

const base = { type: 'normal', start_date: '2026-12-10T02:00:00Z', end_date: '2026-12-10T04:00:00Z', backout_plan: 'Roll back package', test_evidence: true };

test('change risk: low-risk normal change goes to peer review', () => {
  const r = assessRisk(base);
  assert.equal(r.risk, 'Low');
  assert.match(r.approval, /Peer/);
});

test('change risk: missing backout + no tests + outage is high risk and needs CAB', () => {
  const r = assessRisk({ ...base, backout_plan: '', test_evidence: false, outage_required: true, failed_changes_90d: 3 });
  assert.equal(r.score, 70);
  assert.equal(r.risk, 'High');
  assert.match(r.approval, /CAB/);
});

test('change risk: blackout overlap, standard and emergency paths, validation', () => {
  const blackouts = [{ start: '2026-12-10T03:00:00Z', end: '2026-12-11T00:00:00Z' }];
  assert.ok(assessRisk(base, { blackouts }).reasons.some((x) => /blackout/.test(x)));
  assert.equal(assessRisk({ ...base, type: 'standard' }).approval, 'Pre-approved (standard change template)');
  assert.match(assessRisk({ ...base, type: 'emergency' }).approval, /ECAB/);
  const bad = assessRisk({ ...base, end_date: base.start_date });
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0], /after start_date/);
});

test('SLA: business minutes skip nights, weekends, and holidays', () => {
  // Friday 16:00 + 2h business time -> Monday 09:00
  assert.equal(addBusinessMinutes(new Date('2026-12-04T16:00:00Z'), 120).toISOString(), '2026-12-07T09:00:00.000Z');
  // Starting before opening hours
  assert.equal(addBusinessMinutes(new Date('2026-12-07T05:00:00Z'), 30).toISOString(), '2026-12-07T08:30:00.000Z');
  // Holiday on Monday
  const sched = { ...DEFAULT_SCHEDULE, holidays: ['2026-12-07'] };
  assert.equal(addBusinessMinutes(new Date('2026-12-04T16:00:00Z'), 120, sched).toISOString(), '2026-12-08T09:00:00.000Z');
  assert.equal(businessMinutesBetween(new Date('2026-12-04T16:00:00Z'), new Date('2026-12-07T09:00:00Z')), 120);
  assert.throws(() => addBusinessMinutes(new Date('x'), 10), TypeError);
});

test('SLA: pauses extend the due date and stage is computed', () => {
  const r = evaluateSla({
    start: new Date('2026-12-04T15:00:00Z'),
    targetMinutes: 480,
    pauses: [{ start: new Date('2026-12-04T16:00:00Z'), end: new Date('2026-12-07T09:00:00Z') }],
    now: new Date('2026-12-07T12:00:00Z'),
  });
  assert.equal(r.pausedMinutes, 120);
  assert.equal(r.elapsedMinutes, 240);
  assert.equal(r.due.toISOString(), '2026-12-07T16:00:00.000Z');
  assert.equal(r.stage, 'in_progress');
  const late = evaluateSla({ start: new Date('2026-12-07T08:00:00Z'), targetMinutes: 60, now: new Date('2026-12-07T10:00:00Z') });
  assert.equal(late.stage, 'breached');
});
