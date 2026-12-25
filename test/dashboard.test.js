import test from 'node:test';
import assert from 'node:assert/strict';
import * as clock from '../clock.js';
const { nextResetSummary, crossedReset, parseDuration, rollForward, sanitizeCustomTimers } = clock;

test('duration parser rejects garbage and non-finite values instead of using a partial match', () => {
  assert.equal(parseDuration('3h banana'), null);
  assert.equal(parseDuration('1h30'), null);
  assert.equal(parseDuration('-5m'), null);
  assert.equal(parseDuration('9'.repeat(400)), null);
  assert.equal(parseDuration('9'.repeat(400) + 'h'), null);
  assert.equal(parseDuration('1h and 20m'), 80 * 60e3);
  assert.equal(parseDuration('2h 14m'), 134 * 60e3);
  assert.equal(parseDuration('6m0s'), 360e3);
});

test('rollForward never loops or returns NaN on corrupted intervals', () => {
  const now = new Date('2026-12-26T00:00:00Z');
  const past = '2026-12-25T00:00:00Z';
  for (const bad of [-1, NaN, Infinity, 'abc', 0, null]) {
    assert.equal(rollForward(past, bad, now).toISOString(), past.replace('Z', '.000Z'));
  }
  assert.ok(Number.isNaN(rollForward('not a date', 1000, now).getTime()));
});

test('stored custom timers are sanitized without mutating the stored list', () => {
  const stored = [
    { id: 'c1', name: ' Ok ', at: '2026-12-26T01:00:00Z', every: 86400000, created: '2026-12-25T00:00:00Z' },
    { id: 'c1', name: 'Dup', at: '2026-12-26T02:00:00Z', every: 0 },
    { id: 'c2', name: null, at: '2026-12-26T02:00:00Z', every: -5 },
    { id: 'c3', name: 'x', at: true, every: 0 },
    { id: 'bad id', name: 'x', at: '2026-12-26T02:00:00Z' },
    { id: 'c4', name: 'x', at: 'garbage' },
    { id: 'c5', name: 'Tiny', at: '2026-12-26T02:00:00Z', every: 1 },
    null,
  ];
  const copy = JSON.stringify(stored);
  const out = sanitizeCustomTimers(stored);
  assert.deepEqual(out.map(c => c.id), ['c1', 'c2', 'c5']);
  assert.equal(out[0].name, 'Ok');
  assert.equal(out[1].name, 'Timer');
  assert.equal(out[1].every, 0);
  assert.equal(out[2].every, 0); // 1ms repeat would alert every tick
  assert.equal(JSON.stringify(stored), copy);
  assert.deepEqual(sanitizeCustomTimers('nope'), []);
});

test('recurring reset alerts once per crossing, not on every tick or after a long gap', () => {
  const every = 5 * 3600e3;
  const anchor = Date.parse('2026-12-26T00:00:00Z');
  let deadline = null, prev = null, alerts = 0;
  for (let now = anchor - 3000; now <= anchor + 12000; now += 1000) {
    const at = rollForward(new Date(anchor - every), every, new Date(now)).getTime();
    if (crossedReset(deadline, prev, now, 180000)) alerts++;
    deadline = at; prev = now;
  }
  assert.equal(alerts, 1);
  // laptop wake 10 minutes late: stale, no alert
  assert.equal(crossedReset(anchor, anchor - 1000, anchor + 600000, 180000), false);
  // throttled background tab (ticks ~60s apart) still alerts within the allowance
  assert.equal(crossedReset(anchor, anchor - 20000, anchor + 40000, 180000), true);
});

test('nearest reset ignores unconfigured, invalid, and past timers', () => {
  const now = new Date('2026-12-26T00:00:00Z');
  const list = [
    { id:'off', name:'Off', at:null },
    { id:'late', name:'Late', at:'2026-12-25T23:00:00Z' },
    { id:'bad', name:'Bad', at:'invalid' },
    { id:'later', name:'Later', at:'2026-12-26T02:00:00Z' },
    { id:'first', name:'First', at:'2026-12-26T00:15:00Z' }
  ];
  assert.equal(typeof nextResetSummary, 'function');
  const next = nextResetSummary(list, now);
  assert.equal(next.id, 'first');
  assert.equal(next.left, 900000);
  assert.equal(nextResetSummary(list.slice(0,3), now), null);
});

test('detect a reset already observed during the preceding clock tick', () => {
  assert.equal(typeof crossedReset, 'function');
  const deadline = new Date('2026-12-26T00:01:00Z').getTime();
  assert.equal(crossedReset(deadline, deadline - 500, deadline + 500), true);
  assert.equal(crossedReset(deadline, deadline + 500, deadline + 1000), false);
  assert.equal(crossedReset(deadline, deadline - 500, deadline - 100), false);
  assert.equal(crossedReset(null, deadline - 500, deadline + 500), false);
  assert.equal(crossedReset(deadline, deadline - 500, deadline + 120000), false);
});

test('weekly edit controls restore the selected local weekday and time', () => {
  const localTuesday = new Date(2026, 11, 29, 12, 15);
  assert.deepEqual(clock.weeklyFormValues(localTuesday.toISOString()), {weekday: 2, time: '12:15'});
  const localSunday = new Date(2026, 11, 27, 3, 5);
  assert.deepEqual(clock.weeklyFormValues(localSunday.toISOString()), {weekday: 0, time: '03:05'});
  for (const invalid of [undefined, null, '', 'bad date']) {
    assert.deepEqual(clock.weeklyFormValues(invalid), {weekday: 0, time: '09:00'});
  }
});