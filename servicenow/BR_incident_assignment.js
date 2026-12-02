/**
 * Business Rule: Incident - data-driven assignment
 * Table: incident | When: before | Insert: true | Update: true
 * Condition: current.assignment_group.nil() || current.category.changes()
 *
 * Rules are read from table x_demo_itsm_assign_rule (maintained by process owners),
 * evaluated by Script Include ITSMAssignment (same logic as src/assignment.js).
 * "before" rule: sets fields on current; never calls current.update().
 */
(function executeRule(current, previous /*null when async*/) {
  if (!current.assignment_group.nil() && !current.category.changes()) return;

  var rules = [];
  var gr = new GlideRecord('x_demo_itsm_assign_rule');
  gr.addActiveQuery();
  gr.orderBy('order');
  gr.query();
  while (gr.next()) {
    rules.push({
      name: gr.getValue('name'),
      order: parseInt(gr.getValue('order'), 10),
      conditions: JSON.parse(gr.getValue('conditions_json') || '{}'),
      assignment_group: gr.getValue('assignment_group'),
    });
  }

  var incident = {
    category: current.getValue('category'),
    subcategory: current.getValue('subcategory'),
    location: current.location.u_site_code + '',
    short_description: current.getValue('short_description'),
    description: current.getValue('description'),
    ci: current.cmdb_ci.nil() ? null : {
      name: current.cmdb_ci.getDisplayValue(),
      sys_class_name: current.cmdb_ci.sys_class_name + '',
      support_group: current.cmdb_ci.support_group + '',
    },
  };

  var result = new ITSMAssignment().assignIncident(incident, rules, { defaultGroup: gs.getProperty('x_demo_itsm.default_triage_group') });
  current.setValue('assignment_group', result.assignment_group);
  current.work_notes = 'Auto-assigned: ' + result.trace.join('; ');
})(current, previous);
