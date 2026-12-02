'use strict';

/**
 * Data-driven incident assignment.
 *
 * In ServiceNow these rules live in a custom table (or Assignment Data Lookup)
 * maintained by process owners, so routing changes do not need a code deployment.
 * Rules are evaluated in `order`; the first match wins. If nothing matches, the
 * CI's support group is used, then a default triage group.
 *
 * Every decision returns a `trace` so support teams can see *why* a ticket landed with them.
 */

function matches(rule, incident) {
  const c = rule.conditions || {};
  if (c.category && c.category !== incident.category) return false;
  if (c.subcategory && c.subcategory !== incident.subcategory) return false;
  if (c.location && c.location !== incident.location) return false;
  if (c.ci_class && c.ci_class !== (incident.ci && incident.ci.sys_class_name)) return false;
  if (c.keywords && c.keywords.length) {
    const text = `${incident.short_description || ''} ${incident.description || ''}`.toLowerCase();
    if (!c.keywords.some((k) => text.includes(k.toLowerCase()))) return false;
  }
  return true;
}

function validateRules(rules) {
  const errors = [];
  const orders = new Set();
  rules.forEach((r, idx) => {
    if (!r.name) errors.push(`rule[${idx}] has no name`);
    if (!r.assignment_group) errors.push(`rule "${r.name || idx}" has no assignment_group`);
    if (!Number.isInteger(r.order)) errors.push(`rule "${r.name || idx}" needs an integer order`);
    else if (orders.has(r.order)) errors.push(`rule "${r.name}" reuses order ${r.order}`);
    orders.add(r.order);
    if (!r.conditions || !Object.keys(r.conditions).length) errors.push(`rule "${r.name || idx}" has no conditions (would match everything)`);
  });
  return errors;
}

function assignIncident(incident, rules, { defaultGroup = 'Service Desk - Triage' } = {}) {
  const trace = [];
  const active = rules.filter((r) => r.active !== false).sort((a, b) => a.order - b.order);
  for (const rule of active) {
    if (matches(rule, incident)) {
      trace.push(`matched rule "${rule.name}" (order ${rule.order})`);
      return { assignment_group: rule.assignment_group, source: 'rule', rule: rule.name, trace };
    }
    trace.push(`skipped rule "${rule.name}"`);
  }
  if (incident.ci && incident.ci.support_group) {
    trace.push(`fell back to CI support group of ${incident.ci.name}`);
    return { assignment_group: incident.ci.support_group, source: 'ci_support_group', rule: null, trace };
  }
  trace.push('no rule or CI support group; using default');
  return { assignment_group: defaultGroup, source: 'default', rule: null, trace };
}

module.exports = { assignIncident, validateRules, matches };
