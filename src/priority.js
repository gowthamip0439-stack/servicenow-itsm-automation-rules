'use strict';

/**
 * Impact x Urgency -> Priority, matching the ServiceNow out-of-box
 * Priority Lookup Rules (dl_u_priority) for Incident.
 * 1 = High, 2 = Medium, 3 = Low.
 */
const MATRIX = {
  '1': { '1': 1, '2': 2, '3': 3 },
  '2': { '1': 2, '2': 3, '3': 4 },
  '3': { '1': 3, '2': 4, '3': 5 },
};

const LABELS = { 1: '1 - Critical', 2: '2 - High', 3: '3 - Moderate', 4: '4 - Low', 5: '5 - Planning' };

function calculatePriority(impact, urgency) {
  const i = String(impact);
  const u = String(urgency);
  if (!MATRIX[i] || !MATRIX[i][u]) {
    throw new RangeError(`impact and urgency must be 1-3 (got impact=${impact}, urgency=${urgency})`);
  }
  const value = MATRIX[i][u];
  return { value, label: LABELS[value] };
}

module.exports = { calculatePriority, MATRIX, LABELS };
