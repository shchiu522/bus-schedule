import test from 'node:test';
import assert from 'node:assert/strict';

import { ROUTES } from '../js/schedules.js';
import {
  addMinutesToTime,
  computeBusState,
  formatCountdown,
  getDayTypeForDate,
  parseTimeToSeconds,
} from '../js/logic.js';

const uniRoute = ROUTES.find((r) => r.id === 'university');
const dhRoute = ROUTES.find((r) => r.id === 'diamond-hill');

test('routes and trip counts match official schedules', () => {
  assert.ok(uniRoute, 'University route exists');
  assert.ok(dhRoute, 'Diamond Hill route exists');

  const mvToUni = uniRoute.directions.find((d) => d.id === 'mv-to-uni');
  const uniToMv = uniRoute.directions.find((d) => d.id === 'uni-to-mv');
  const scToMv = uniRoute.directions.find((d) => d.id === 'sc-to-mv');

  assert.equal(mvToUni.schedules.weekday.length, 45);
  assert.equal(uniToMv.schedules.weekday.length, 45);
  assert.equal(scToMv.schedules.weekday.length, 45);
  assert.equal(mvToUni.schedules.saturday.length, 0);
  assert.equal(mvToUni.schedules.sunday.length, 0);

  const mvToDh = dhRoute.directions.find((d) => d.id === 'mv-to-dh');
  const dhToMv = dhRoute.directions.find((d) => d.id === 'dh-to-mv');

  assert.equal(mvToDh.schedules.weekday.length, 17);
  assert.equal(mvToDh.schedules.saturday.length, 11);
  assert.equal(mvToDh.schedules.sunday.length, 10);

  assert.equal(dhToMv.schedules.weekday.length, 12);
  assert.equal(dhToMv.schedules.saturday.length, 5);
  assert.equal(dhToMv.schedules.sunday.length, 8);
});

test('all schedules are HH:MM formatted and strictly ascending', () => {
  const hhmmRegex = /^\d{2}:\d{2}$/;
  for (const route of ROUTES) {
    for (const dir of route.directions) {
      for (const dayType of ['weekday', 'saturday', 'sunday']) {
        const list = dir.schedules[dayType];
        let prev = -1;
        for (const t of list) {
          assert.match(t, hhmmRegex, `${route.id}/${dir.id}/${dayType}: ${t}`);
          const sec = parseTimeToSeconds(t);
          assert.ok(sec > prev, `${route.id}/${dir.id}/${dayType} not strictly ascending at ${t}`);
          prev = sec;
        }
      }
    }
  }
});

test('Sunshine City to Monte Vista departures are exactly +10 min after University Station', () => {
  const uniToMv = uniRoute.directions.find((d) => d.id === 'uni-to-mv').schedules.weekday;
  const scToMv = uniRoute.directions.find((d) => d.id === 'sc-to-mv').schedules.weekday;
  assert.equal(scToMv.length, uniToMv.length);
  for (let i = 0; i < uniToMv.length; i += 1) {
    assert.equal(scToMv[i], addMinutesToTime(uniToMv[i], 10));
  }
});

test('computeBusState handles before first bus, exact second, justDeparted, and midday break', () => {
  // Tuesday 2026-12-15
  const early = new Date(2026, 11, 15, 6, 30, 0);
  assert.equal(getDayTypeForDate(early), 'weekday');
  const sEarly = computeBusState(uniRoute, 'mv-to-uni', 'weekday', early);
  assert.equal(sEarly.status, 'upcoming');
  assert.equal(sEarly.nextTime, '06:50');
  assert.equal(sEarly.secondsUntil, 20 * 60);
  assert.equal(sEarly.justDeparted, false);

  // Exact departure second 06:50:00
  const exact = new Date(2026, 11, 15, 6, 50, 0);
  const sExact = computeBusState(uniRoute, 'mv-to-uni', 'weekday', exact);
  assert.equal(sExact.status, 'upcoming');
  assert.equal(sExact.nextTime, '06:50');
  assert.equal(sExact.secondsUntil, 0);
  assert.equal(sExact.isUrgent, true);

  // 1 second after 06:50 -> 07:10 with justDeparted = true
  const after1s = new Date(2026, 11, 15, 6, 50, 1);
  const sAfter = computeBusState(uniRoute, 'mv-to-uni', 'weekday', after1s);
  assert.equal(sAfter.nextTime, '07:10');
  assert.equal(sAfter.prevTime, '06:50');
  assert.equal(sAfter.justDeparted, true);

  // Midday gap at 13:30 -> next is 15:00
  const midday = new Date(2026, 11, 15, 13, 30, 0);
  const sMid = computeBusState(uniRoute, 'mv-to-uni', 'weekday', midday);
  assert.equal(sMid.nextTime, '15:00');
  assert.deepEqual(sMid.upcomingTimes, ['15:20', '15:40', '16:00']);
});

test('computeBusState handles ended service and weekend next-service lookup', () => {
  // Tuesday 22:00 -> next service Wednesday 06:50
  const tueNight = new Date(2026, 11, 15, 22, 0, 0);
  const sTueEnd = computeBusState(uniRoute, 'mv-to-uni', 'weekday', tueNight);
  assert.equal(sTueEnd.status, 'ended');
  assert.equal(sTueEnd.lastTime, '21:20');
  assert.equal(sTueEnd.nextServiceInfo.daysAhead, 1);
  assert.equal(sTueEnd.nextServiceInfo.weekdayIndex, 3); // Wednesday
  assert.equal(sTueEnd.nextServiceInfo.firstTime, '06:50');

  // Friday 2026-12-18 22:00 on University -> skips Sat/Sun -> Monday 06:50
  const friNight = new Date(2026, 11, 18, 22, 0, 0);
  const sFriEnd = computeBusState(uniRoute, 'mv-to-uni', 'weekday', friNight);
  assert.equal(sFriEnd.status, 'ended');
  assert.equal(sFriEnd.nextServiceInfo.daysAhead, 3);
  assert.equal(sFriEnd.nextServiceInfo.weekdayIndex, 1); // Monday
  assert.equal(sFriEnd.nextServiceInfo.firstTime, '06:50');

  // Saturday 2026-12-19 10:00 on University -> no-service-day -> Monday 06:50
  const satMorning = new Date(2026, 11, 19, 10, 0, 0);
  assert.equal(getDayTypeForDate(satMorning), 'saturday');
  const sSatUni = computeBusState(uniRoute, 'mv-to-uni', 'saturday', satMorning);
  assert.equal(sSatUni.status, 'no-service-day');
  assert.equal(sSatUni.nextServiceInfo.daysAhead, 2);
  assert.equal(sSatUni.nextServiceInfo.weekdayIndex, 1);
  assert.equal(sSatUni.nextServiceInfo.firstTime, '06:50');

  // Saturday 10:00 on Diamond Hill (dh-to-mv) -> 16:20
  const sSatDh = computeBusState(dhRoute, 'dh-to-mv', 'saturday', satMorning);
  assert.equal(sSatDh.status, 'upcoming');
  assert.equal(sSatDh.nextTime, '16:20');

  // Sunday 2026-12-20 08:30 on Diamond Hill (dh-to-mv) -> 09:20
  const sunMorning = new Date(2026, 11, 20, 8, 30, 0);
  assert.equal(getDayTypeForDate(sunMorning), 'sunday');
  const sSunDh = computeBusState(dhRoute, 'dh-to-mv', 'sunday', sunMorning);
  assert.equal(sSunDh.status, 'upcoming');
  assert.equal(sSunDh.nextTime, '09:20');
});

test('formatCountdown formats English and Chinese clearly', () => {
  assert.equal(formatCountdown(45, 'en'), '45 s');
  assert.equal(formatCountdown(125, 'en'), '2 min 05 s');
  assert.equal(formatCountdown(4500, 'en'), '1 hr 15 min');

  assert.equal(formatCountdown(45, 'zh'), '45 秒');
  assert.equal(formatCountdown(125, 'zh'), '2 分 05 秒');
  assert.equal(formatCountdown(4500, 'zh'), '1 小時 15 分');
});
