import test from 'node:test';
import assert from 'node:assert/strict';

import { STOPS, ROUTES } from '../js/schedules.js';
import {
  addMinutesToTime,
  buildReminderId,
  calculateDistanceMeters,
  computeBusState,
  computeCatchability,
  createReminder,
  estimateWalkTime,
  findClosestStop,
  findDueReminders,
  formatCountdown,
  formatDistance,
  getDayLabelKeyForRoute,
  getDayOptionsForRoute,
  getDayTypeForDate,
  getLocalDateKey,
  parseTimeToSeconds,
  pruneReminders,
  resolveRouteForStop,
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
  assert.equal(mvToUni.schedules.saturday.length, 42);
  assert.equal(uniToMv.schedules.saturday.length, 42);
  assert.equal(scToMv.schedules.saturday.length, 42);
  assert.equal(mvToUni.schedules.sunday.length, 42);
  assert.equal(uniToMv.schedules.sunday.length, 42);
  assert.equal(scToMv.schedules.sunday.length, 42);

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
  const uniDir = uniRoute.directions.find((d) => d.id === 'uni-to-mv');
  const scDir = uniRoute.directions.find((d) => d.id === 'sc-to-mv');
  for (const dayType of ['weekday', 'saturday', 'sunday']) {
    const uniToMv = uniDir.schedules[dayType];
    const scToMv = scDir.schedules[dayType];
    assert.equal(scToMv.length, uniToMv.length, `${dayType} length mismatch`);
    for (let i = 0; i < uniToMv.length; i += 1) {
      assert.equal(scToMv[i], addMinutesToTime(uniToMv[i], 10), `${dayType}[${i}]`);
    }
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

  // Friday 2026-12-18 22:00 on University -> next service is Saturday 07:25
  const friNight = new Date(2026, 11, 18, 22, 0, 0);
  const sFriEnd = computeBusState(uniRoute, 'mv-to-uni', 'weekday', friNight);
  assert.equal(sFriEnd.status, 'ended');
  assert.equal(sFriEnd.nextServiceInfo.daysAhead, 1);
  assert.equal(sFriEnd.nextServiceInfo.weekdayIndex, 6); // Saturday
  assert.equal(sFriEnd.nextServiceInfo.firstTime, '07:25');

  // Saturday 2026-12-19 07:30 on University (mv-to-uni) -> skips gap after 07:25 -> 08:10
  const satEarly = new Date(2026, 11, 19, 7, 30, 0);
  assert.equal(getDayTypeForDate(satEarly), 'saturday');
  const sSatUniMorning = computeBusState(uniRoute, 'mv-to-uni', 'saturday', satEarly);
  assert.equal(sSatUniMorning.status, 'upcoming');
  assert.equal(sSatUniMorning.nextTime, '08:10');

  // Saturday 21:30 on University (mv-to-uni) -> 21:40
  const satLate = new Date(2026, 11, 19, 21, 30, 0);
  const sSatUniLate = computeBusState(uniRoute, 'mv-to-uni', 'saturday', satLate);
  assert.equal(sSatUniLate.status, 'upcoming');
  assert.equal(sSatUniLate.nextTime, '21:40');

  // Sunday 2026-12-20 22:05 on University (sc-to-mv) -> 22:10; 22:15 -> ended, next Monday 07:20
  const sunBeforeLast = new Date(2026, 11, 20, 22, 5, 0);
  const sSunSc = computeBusState(uniRoute, 'sc-to-mv', 'sunday', sunBeforeLast);
  assert.equal(sSunSc.status, 'upcoming');
  assert.equal(sSunSc.nextTime, '22:10');

  const sunAfterLast = new Date(2026, 11, 20, 22, 15, 0);
  const sSunScEnd = computeBusState(uniRoute, 'sc-to-mv', 'sunday', sunAfterLast);
  assert.equal(sSunScEnd.status, 'ended');
  assert.equal(sSunScEnd.nextServiceInfo.daysAhead, 1);
  assert.equal(sSunScEnd.nextServiceInfo.weekdayIndex, 1); // Monday
  assert.equal(sSunScEnd.nextServiceInfo.firstTime, '07:20');

  // Synthetic weekday-only route verifies no-service-day handling on weekends
  const weekdayOnlyRoute = {
    directions: [
      {
        id: 'wd-only',
        schedules: { weekday: ['06:50'], saturday: [], sunday: [] },
      },
    ],
  };
  const satMorning = new Date(2026, 11, 19, 10, 0, 0);
  const sNoService = computeBusState(weekdayOnlyRoute, 'wd-only', 'saturday', satMorning);
  assert.equal(sNoService.status, 'no-service-day');
  assert.equal(sNoService.nextServiceInfo.daysAhead, 2);
  assert.equal(sNoService.nextServiceInfo.weekdayIndex, 1);
  assert.equal(sNoService.nextServiceInfo.firstTime, '06:50');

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

test('getDayOptionsForRoute merges weekend on University line and keeps separate pills on Diamond Hill', () => {
  const uniOpts = getDayOptionsForRoute(uniRoute);
  assert.equal(uniOpts.length, 2);
  assert.deepEqual(uniOpts[1], {
    value: 'sunday',
    matches: ['saturday', 'sunday'],
    labelKey: 'weekend',
  });
  assert.equal(getDayLabelKeyForRoute(uniRoute, 'weekday'), 'weekday');
  assert.equal(getDayLabelKeyForRoute(uniRoute, 'saturday'), 'weekend');
  assert.equal(getDayLabelKeyForRoute(uniRoute, 'sunday'), 'weekend');

  const dhOpts = getDayOptionsForRoute(dhRoute);
  assert.equal(dhOpts.length, 3);
  assert.equal(getDayLabelKeyForRoute(dhRoute, 'saturday'), 'saturday');
  assert.equal(getDayLabelKeyForRoute(dhRoute, 'sunday'), 'sunday');
});

test('reminder helpers build ids, clamp lead times, trigger due alerts, and prune expired entries', () => {
  const now = new Date(2026, 11, 20, 17, 2, 0); // 2026-12-20 17:02:00
  const dateKey = getLocalDateKey(now);
  assert.equal(dateKey, '2026-12-20');
  assert.equal(
    buildReminderId(dateKey, 'university', 'mv-to-uni', '17:15'),
    '2026-12-20|university|mv-to-uni|17:15'
  );

  // Past departure returns null
  assert.equal(
    createReminder({
      routeId: 'university',
      directionId: 'mv-to-uni',
      time: '17:00',
      leadMinutes: 5,
      nowDate: now,
    }),
    null
  );

  // Normal lead time (17:15 with 5 min lead -> alerts at 17:10)
  const rNormal = createReminder({
    routeId: 'university',
    directionId: 'mv-to-uni',
    time: '17:15',
    leadMinutes: 5,
    nowDate: now,
  });
  assert.ok(rNormal);
  assert.equal(rNormal.notifyTime, '17:10');
  assert.equal(rNormal.leadMinutes, 5);
  assert.equal(rNormal.triggered, false);

  // Clamped lead time (17:05 is only 3 min away, 5 min lead -> clamps to 0 min at 17:05)
  const rClamped = createReminder({
    routeId: 'university',
    directionId: 'mv-to-uni',
    time: '17:05',
    leadMinutes: 5,
    nowDate: now,
  });
  assert.ok(rClamped);
  assert.equal(rClamped.notifyTime, '17:05');
  assert.equal(rClamped.leadMinutes, 0);

  // At 17:02 nothing is due
  assert.equal(findDueReminders([rNormal, rClamped], now.getTime()).length, 0);

  // At 17:05:00 clamped reminder is due
  const at1705 = new Date(2026, 11, 20, 17, 5, 0).getTime();
  const dueAt1705 = findDueReminders([rNormal, rClamped], at1705);
  assert.equal(dueAt1705.length, 1);
  assert.equal(dueAt1705[0].time, '17:05');

  // After triggering rClamped, it is pruned once past departure while rNormal stays
  const triggeredClamped = { ...rClamped, triggered: true };
  const after1705 = new Date(2026, 11, 20, 17, 5, 30).getTime();
  const remaining = pruneReminders([rNormal, triggeredClamped], after1705);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].time, '17:15');

  // Untriggered reminder more than 1 min past departure is pruned
  const at1717 = new Date(2026, 11, 20, 17, 17, 0).getTime();
  assert.equal(pruneReminders([rNormal], at1717).length, 0);
});

test('location helpers calculate distances, walk ETAs, closest stop, and route switching', () => {
  // Distance to self is 0
  assert.equal(
    Math.round(
      calculateDistanceMeters(
        STOPS['monte-vista'].lat,
        STOPS['monte-vista'].lng,
        STOPS['monte-vista'].lat,
        STOPS['monte-vista'].lng
      )
    ),
    0
  );

  // Monte Vista to Sunshine City is ~1.2 km straight-line
  const mvToSc = calculateDistanceMeters(
    STOPS['monte-vista'].lat,
    STOPS['monte-vista'].lng,
    STOPS['sunshine-city'].lat,
    STOPS['sunshine-city'].lng
  );
  assert.ok(mvToSc > 1000 && mvToSc < 1500, `Unexpected MV->SC distance: ${mvToSc}`);

  // Monte Vista to Diamond Hill is ~10-11 km straight-line
  const mvToDh = calculateDistanceMeters(
    STOPS['monte-vista'].lat,
    STOPS['monte-vista'].lng,
    STOPS['diamond-hill'].lat,
    STOPS['diamond-hill'].lng
  );
  assert.ok(mvToDh > 9500 && mvToDh < 12000, `Unexpected MV->DH distance: ${mvToDh}`);

  // Walk-time estimate: <= 60 m is at stop; 400 m straight -> 500 m walk -> ceil(500/78)=7 min
  assert.deepEqual(estimateWalkTime(45), {
    straightMeters: 45,
    walkMeters: 56,
    walkMinutes: 0,
    isAtStop: true,
  });
  assert.deepEqual(estimateWalkTime(400), {
    straightMeters: 400,
    walkMeters: 500,
    walkMinutes: 7,
    isAtStop: false,
  });

  // Format distance
  assert.equal(formatDistance(240), '240 m');
  assert.equal(formatDistance(1240), '1.2 km');

  // Closest stop detection across all 4 stops
  assert.equal(findClosestStop(22.4272, 114.2435, STOPS).closest.stop.id, 'monte-vista');
  assert.equal(findClosestStop(22.4245, 114.2320, STOPS).closest.stop.id, 'sunshine-city');
  assert.equal(findClosestStop(22.4133, 114.2101, STOPS).closest.stop.id, 'university-station');
  assert.equal(findClosestStop(22.3402, 114.2015, STOPS).closest.stop.id, 'diamond-hill');

  // Route resolution preserves active tab when at Monte Vista
  assert.deepEqual(resolveRouteForStop('sunshine-city', 'diamond-hill'), {
    routeId: 'university',
    directionId: 'sc-to-mv',
  });
  assert.deepEqual(resolveRouteForStop('university-station', 'diamond-hill'), {
    routeId: 'university',
    directionId: 'uni-to-mv',
  });
  assert.deepEqual(resolveRouteForStop('diamond-hill', 'university'), {
    routeId: 'diamond-hill',
    directionId: 'dh-to-mv',
  });
  assert.deepEqual(resolveRouteForStop('monte-vista', 'diamond-hill'), {
    routeId: 'diamond-hill',
    directionId: 'mv-to-dh',
  });
  assert.deepEqual(resolveRouteForStop('monte-vista', 'university'), {
    routeId: 'university',
    directionId: 'mv-to-uni',
  });
});

test('computeCatchability reports at-stop, plenty-time, leave-now, tight, and no-bus states', () => {
  const now = new Date(2026, 11, 20, 18, 0, 0); // Sunday 18:00:00
  const upcomingState = {
    status: 'upcoming',
    nextIndex: 0,
    nextTime: '18:10',
    secondsUntil: 600,
    times: ['18:10', '18:25', '18:40'],
  };

  // At stop
  assert.deepEqual(computeCatchability(upcomingState, 0, true, now), {
    status: 'at-stop',
    leaveInMinutes: 0,
    nextCatchableTime: '18:10',
  });

  // Plenty of time (10 min until bus, 4 min walk -> 6 min slack)
  assert.deepEqual(computeCatchability(upcomingState, 4, false, now), {
    status: 'plenty-time',
    leaveInMinutes: 6,
    nextCatchableTime: '18:10',
  });

  // Leave now (10 min until bus, 8 min walk -> 2 min slack)
  assert.deepEqual(computeCatchability(upcomingState, 8, false, now), {
    status: 'leave-now',
    leaveInMinutes: 0,
    nextCatchableTime: '18:10',
  });

  // Tight with next catchable bus (10 min until bus, 15 min walk -> catches 18:25)
  assert.deepEqual(computeCatchability(upcomingState, 15, false, now), {
    status: 'tight',
    leaveInMinutes: null,
    nextCatchableTime: '18:25',
  });

  // Tight with no catchable bus left
  assert.deepEqual(computeCatchability(upcomingState, 45, false, now), {
    status: 'tight',
    leaveInMinutes: null,
    nextCatchableTime: null,
  });

  // Ended / no-bus state
  assert.deepEqual(computeCatchability({ status: 'ended' }, 5, false, now), {
    status: 'no-bus',
    leaveInMinutes: null,
    nextCatchableTime: null,
  });
});
