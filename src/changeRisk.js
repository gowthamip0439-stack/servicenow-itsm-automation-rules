'use strict';

/**
 * Change risk assessment.
 *
 * A transparent, weighted model similar to a Risk Conditions / Risk Assessment
 * setup: each factor adds points, the total maps to a risk level, and the risk
 * level drives the approval path (peer, CAB, or emergency CAB).
 */

const FACTORS = [
  { key: 'ciCritical', points: 25, test: (c) => c.ci_business_criticality === '1 - most critical', reason: 'Affects a most-critical CI' },
  { key: 'outage', points: 20, test: (c) => c.outage_required === true, reason: 'Requires a service outage' },
  { key: 'noBackout', points: 20, test: (c) => !c.backout_plan || !String(c.backout_plan).trim(), reason: 'No backout plan documented' },
  { key: 'noTest', points: 15, test: (c) => !c.test_evidence, reason: 'No test evidence attached' },
  { key: 'failures', points: 15, test: (c) => (c.failed_changes_90d || 0) >= 2, reason: '2+ failed changes on this CI in 90 days' },
  { key: 'blackout', points: 25, test: (c, ctx) => overlapsBlackout(c, ctx.blackouts), reason: 'Planned window overlaps a blackout window' },
  { key: 'manyCis', points: 10, test: (c) => (c.affected_ci_count || 1) > 10, reason: 'More than 10 affected CIs' },
];

function overlapsBlackout(change, blackouts = []) {
  const s = Date.parse(change.start_date);
  const e = Date.parse(change.end_date);
  if (Number.isNaN(s) || Number.isNaN(e)) return false;
  return blackouts.some((b) => s < Date.parse(b.end) && e > Date.parse(b.start));
}

function validateChange(change) {
  const errors = [];
  if (!['normal', 'standard', 'emergency'].includes(change.type)) errors.push('type must be normal, standard, or emergency');
  const s = Date.parse(change.start_date);
  const e = Date.parse(change.end_date);
  if (Number.isNaN(s) || Number.isNaN(e)) errors.push('start_date and end_date must be valid dates');
  else if (e <= s) errors.push('end_date must be after start_date');
  return errors;
}

function assessRisk(change, { blackouts = [] } = {}) {
  const errors = validateChange(change);
  if (errors.length) return { ok: false, errors };

  if (change.type === 'standard') {
    return { ok: true, score: 0, risk: 'Low', approval: 'Pre-approved (standard change template)', reasons: ['Standard change'] };
  }

  const reasons = [];
  let score = 0;
  for (const f of FACTORS) {
    if (f.test(change, { blackouts })) {
      score += f.points;
      reasons.push(`${f.reason} (+${f.points})`);
    }
  }
  const risk = score >= 60 ? 'High' : score >= 30 ? 'Moderate' : 'Low';
  let approval;
  if (change.type === 'emergency') approval = 'Emergency CAB (ECAB)';
  else if (risk === 'High') approval = 'CAB + Change Manager';
  else if (risk === 'Moderate') approval = 'Change Manager';
  else approval = 'Peer review / assignment group manager';

  return { ok: true, score, risk, approval, reasons };
}

module.exports = { assessRisk, overlapsBlackout, validateChange, FACTORS };
