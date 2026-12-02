/**
 * UI Action: Assess Risk (server-side)
 * Table: change_request | Form button | Condition: current.state == -5 (New) && gs.hasRole('itil')
 *
 * Uses Script Include ChangeRiskAssessor (same logic as src/changeRisk.js).
 * Blackout windows come from the instance's blackout schedules (cmn_schedule type=blackout).
 */
var blackouts = [];
var span = new GlideRecord('cmn_schedule_span');
span.addQuery('schedule.type', 'blackout');
span.query();
while (span.next()) {
  blackouts.push({ start: span.start_date_time.getGlideObject().getValue(), end: span.end_date_time.getGlideObject().getValue() });
}

var result = new ChangeRiskAssessor().assessRisk({
  type: current.getValue('type'),
  start_date: current.start_date.getGlideObject().getValue(),
  end_date: current.end_date.getGlideObject().getValue(),
  outage_required: current.getValue('u_outage_required') === '1',
  ci_business_criticality: current.cmdb_ci.business_criticality.getDisplayValue(),
  backout_plan: current.getValue('backout_plan'),
  test_evidence: !current.test_plan.nil(),
  failed_changes_90d: new ChangeRiskAssessor().failedChangesOnCi(current.getValue('cmdb_ci'), 90),
}, { blackouts: blackouts });

if (!result.ok) {
  gs.addErrorMessage(result.errors.join('<br/>'));
} else {
  current.setValue('risk', { High: 2, Moderate: 3, Low: 4 }[result.risk]);
  current.work_notes = 'Risk ' + result.risk + ' (score ' + result.score + '). Approval: ' + result.approval + '\n- ' + result.reasons.join('\n- ');
  current.update();
  gs.addInfoMessage('Risk assessed as ' + result.risk + '. Approval path: ' + result.approval);
}
action.setRedirectURL(current);
