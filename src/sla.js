'use strict';

/**
 * Business-hours SLA calculation (like a ServiceNow SLA Definition with a schedule).
 *
 * Times are treated as wall-clock time in the schedule's zone and handled in UTC
 * internally to avoid DST surprises in this demo. A production SLA uses the
 * instance schedule (cmn_schedule) and its time zone.
 */

const MIN = 60 * 1000;

const DEFAULT_SCHEDULE = {
  days: [1, 2, 3, 4, 5], // Mon-Fri (0 = Sunday)
  startHour: 8,
  endHour: 17,
  holidays: [], // 'YYYY-MM-DD'
};

function isWorkingDay(date, schedule) {
  const day = date.getUTCDay();
  const iso = date.toISOString().slice(0, 10);
  return schedule.days.includes(day) && !schedule.holidays.includes(iso);
}

/** Add `minutes` of business time to `start`. */
function addBusinessMinutes(start, minutes, schedule = DEFAULT_SCHEDULE) {
  if (!(start instanceof Date) || Number.isNaN(start.getTime())) throw new TypeError('start must be a valid Date');
  if (!(minutes >= 0)) throw new RangeError('minutes must be >= 0');
  if (schedule.endHour <= schedule.startHour) throw new RangeError('schedule endHour must be after startHour');

  let cursor = new Date(start.getTime());
  let remaining = minutes;
  for (let guard = 0; guard < 3660; guard++) {
    const dayStart = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate(), schedule.startHour));
    const dayEnd = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate(), schedule.endHour));
    if (isWorkingDay(cursor, schedule) && cursor < dayEnd) {
      if (cursor < dayStart) cursor = dayStart;
      const available = (dayEnd - cursor) / MIN;
      if (remaining <= available) return new Date(cursor.getTime() + remaining * MIN);
      remaining -= available;
    }
    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1, schedule.startHour));
  }
  throw new Error('Schedule has no working time in the next 10 years');
}

/** Business minutes elapsed between two instants. */
function businessMinutesBetween(start, end, schedule = DEFAULT_SCHEDULE) {
  if (end <= start) return 0;
  let total = 0;
  let cursor = new Date(start.getTime());
  while (cursor < end) {
    const dayStart = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate(), schedule.startHour));
    const dayEnd = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate(), schedule.endHour));
    if (isWorkingDay(cursor, schedule)) {
      const from = cursor > dayStart ? cursor : dayStart;
      const to = end < dayEnd ? end : dayEnd;
      if (to > from) total += (to - from) / MIN;
    }
    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1));
  }
  return Math.round(total);
}

/**
 * Evaluate an SLA task: due date (shifted by paused business time), elapsed %, and stage.
 * @param {object} p
 * @param {Date} p.start
 * @param {number} p.targetMinutes   business minutes allowed
 * @param {{start: Date, end: Date}[]} [p.pauses]  e.g. "Awaiting caller"
 * @param {Date} p.now
 */
function evaluateSla({ start, targetMinutes, pauses = [], now, schedule = DEFAULT_SCHEDULE }) {
  const paused = pauses.reduce((sum, p) => sum + businessMinutesBetween(p.start, p.end || now, schedule), 0);
  const elapsed = Math.max(0, businessMinutesBetween(start, now, schedule) - paused);
  const due = addBusinessMinutes(start, targetMinutes + paused, schedule);
  const pct = Math.round((elapsed / targetMinutes) * 100);
  const stage = pct >= 100 ? 'breached' : pct >= 75 ? 'warning' : 'in_progress';
  return { due, elapsedMinutes: elapsed, pausedMinutes: paused, percentage: pct, stage };
}

module.exports = { addBusinessMinutes, businessMinutesBetween, evaluateSla, DEFAULT_SCHEDULE };
