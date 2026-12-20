/**
 * Pure schedule & countdown calculation logic.
 */

import { I18N } from './schedules.js';

/**
 * Convert 'HH:MM' string into total seconds since midnight.
 * @param {string} hhmm
 * @returns {number}
 */
export function parseTimeToSeconds(hhmm) {
  const [hoursStr, minsStr] = hhmm.split(':');
  const hours = Number(hoursStr);
  const mins = Number(minsStr);
  return hours * 3600 + mins * 60;
}

/**
 * Add minutes to a 'HH:MM' string, returning 'HH:MM'.
 * @param {string} hhmm
 * @param {number} minutes
 * @returns {string}
 */
export function addMinutesToTime(hhmm, minutes) {
  const [hoursStr, minsStr] = hhmm.split(':');
  const totalMins = (Number(hoursStr) * 60 + Number(minsStr) + minutes) % (24 * 60);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Map a Date instance to the schedule day-type key.
 * @param {Date} date
 * @returns {'weekday' | 'saturday' | 'sunday'}
 */
export function getDayTypeForDate(date) {
  const day = date.getDay();
  if (day === 0) return 'sunday';
  if (day === 6) return 'saturday';
  return 'weekday';
}

/**
 * Find the next calendar day (within 1..7 days ahead) that has departures for a direction.
 * @param {object} direction
 * @param {Date} fromDate
 * @returns {{ daysAhead: number, weekdayIndex: number, dayType: string, firstTime: string } | null}
 */
export function findNextServiceDay(direction, fromDate) {
  for (let daysAhead = 1; daysAhead <= 7; daysAhead += 1) {
    const candidate = new Date(
      fromDate.getFullYear(),
      fromDate.getMonth(),
      fromDate.getDate() + daysAhead,
      12,
      0,
      0
    );
    const dayType = getDayTypeForDate(candidate);
    const times = direction.schedules[dayType] || [];
    if (times.length > 0) {
      return {
        daysAhead,
        weekdayIndex: candidate.getDay(),
        dayType,
        firstTime: times[0],
      };
    }
  }
  return null;
}

/**
 * Compute live departure state for a route direction given an active dayType and current Date.
 * @param {object} route
 * @param {string} directionId
 * @param {'weekday' | 'saturday' | 'sunday'} activeDayType
 * @param {Date} nowDate
 */
export function computeBusState(route, directionId, activeDayType, nowDate) {
  const direction = route.directions.find((d) => d.id === directionId) || route.directions[0];
  const times = direction.schedules[activeDayType] || [];
  const nowSeconds =
    nowDate.getHours() * 3600 + nowDate.getMinutes() * 60 + nowDate.getSeconds();

  if (times.length === 0) {
    return {
      status: 'no-service-day',
      direction,
      times,
      nextIndex: -1,
      nextTime: null,
      secondsUntil: null,
      upcomingTimes: [],
      prevTime: null,
      justDeparted: false,
      progressRatio: 0,
      isUrgent: false,
      lastTime: null,
      nextServiceInfo: findNextServiceDay(direction, nowDate),
    };
  }

  let nextIndex = -1;
  for (let i = 0; i < times.length; i += 1) {
    if (parseTimeToSeconds(times[i]) >= nowSeconds) {
      nextIndex = i;
      break;
    }
  }

  if (nextIndex === -1) {
    return {
      status: 'ended',
      direction,
      times,
      nextIndex: -1,
      nextTime: null,
      secondsUntil: null,
      upcomingTimes: [],
      prevTime: times[times.length - 1],
      justDeparted: nowSeconds - parseTimeToSeconds(times[times.length - 1]) < 60,
      progressRatio: 1,
      isUrgent: false,
      lastTime: times[times.length - 1],
      nextServiceInfo: findNextServiceDay(direction, nowDate),
    };
  }

  const nextTime = times[nextIndex];
  const nextSeconds = parseTimeToSeconds(nextTime);
  const secondsUntil = Math.max(0, nextSeconds - nowSeconds);
  const prevTime = nextIndex > 0 ? times[nextIndex - 1] : null;
  const justDeparted =
    prevTime !== null && nowSeconds - parseTimeToSeconds(prevTime) < 60;

  let progressRatio = 0;
  if (prevTime !== null) {
    const prevSeconds = parseTimeToSeconds(prevTime);
    const interval = Math.max(1, nextSeconds - prevSeconds);
    progressRatio = Math.min(1, Math.max(0, (nowSeconds - prevSeconds) / interval));
  } else {
    // Before first bus of the day: fill over the 30 minutes leading up to departure
    const windowSec = 30 * 60;
    progressRatio = Math.min(1, Math.max(0, 1 - secondsUntil / windowSec));
  }

  return {
    status: 'upcoming',
    direction,
    times,
    nextIndex,
    nextTime,
    secondsUntil,
    upcomingTimes: times.slice(nextIndex + 1, nextIndex + 4),
    prevTime,
    justDeparted,
    progressRatio,
    isUrgent: secondsUntil <= 300,
    lastTime: times[times.length - 1],
    nextServiceInfo: null,
  };
}

/**
 * Format remaining seconds into a crisp human-readable countdown string.
 * @param {number} secondsUntil
 * @param {'en' | 'zh'} lang
 * @returns {string}
 */
export function formatCountdown(secondsUntil, lang = 'en') {
  const s = Math.max(0, Math.floor(secondsUntil));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;

  if (lang === 'zh') {
    if (s === 0) return '即將開出';
    if (hours > 0) {
      return `${hours} 小時 ${minutes} 分`;
    }
    if (minutes > 0) {
      return `${minutes} 分 ${String(seconds).padStart(2, '0')} 秒`;
    }
    return `${seconds} 秒`;
  }

  if (s === 0) return 'Now';
  if (hours > 0) {
    return `${hours} hr ${minutes} min`;
  }
  if (minutes > 0) {
    return `${minutes} min ${String(seconds).padStart(2, '0')} s`;
  }
  return `${seconds} s`;
}

/**
 * Format next service day label for empty states.
 * @param {{ daysAhead: number, weekdayIndex: number, firstTime: string } | null} nextServiceInfo
 * @param {'en' | 'zh'} lang
 * @returns {string}
 */
export function formatNextServiceLabel(nextServiceInfo, lang = 'en') {
  if (!nextServiceInfo) return '';
  const dict = I18N[lang] || I18N.en;
  const dayLabel =
    nextServiceInfo.daysAhead === 1
      ? dict.tomorrow
      : dict.weekdaysFull[nextServiceInfo.weekdayIndex];
  return `${dayLabel} ${nextServiceInfo.firstTime}`;
}

/**
 * Format clock time HH:MM:SS.
 * @param {Date} date
 * @returns {string}
 */
export function formatClock(date) {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

/**
 * Return the day-type pill options for a route.
 * Routes with `mergeWeekend: true` combine Saturday and Sunday/Holiday into one pill.
 * @param {object} route
 * @returns {Array<{ value: 'weekday' | 'saturday' | 'sunday', matches: Array<'weekday' | 'saturday' | 'sunday'>, labelKey: string }>}
 */
export function getDayOptionsForRoute(route) {
  if (route && route.mergeWeekend) {
    return [
      { value: 'weekday', matches: ['weekday'], labelKey: 'weekday' },
      { value: 'sunday', matches: ['saturday', 'sunday'], labelKey: 'weekend' },
    ];
  }
  return [
    { value: 'weekday', matches: ['weekday'], labelKey: 'weekday' },
    { value: 'saturday', matches: ['saturday'], labelKey: 'saturday' },
    { value: 'sunday', matches: ['sunday'], labelKey: 'sunday' },
  ];
}

/**
 * Resolve the I18N dayTypes key for a given route and active day type.
 * @param {object} route
 * @param {'weekday' | 'saturday' | 'sunday'} dayType
 * @returns {string}
 */
export function getDayLabelKeyForRoute(route, dayType) {
  const match = getDayOptionsForRoute(route).find((opt) => opt.matches.includes(dayType));
  return match ? match.labelKey : dayType;
}

/**
 * Format a Date's local calendar day as 'YYYY-MM-DD'.
 * @param {Date} date
 * @returns {string}
 */
export function getLocalDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Build a stable identifier for a single-day bus departure reminder.
 * @param {string} dateKey
 * @param {string} routeId
 * @param {string} directionId
 * @param {string} time
 * @returns {string}
 */
export function buildReminderId(dateKey, routeId, directionId, time) {
  return `${dateKey}|${routeId}|${directionId}|${time}`;
}

/**
 * Create a departure reminder for a selected time slot on `nowDate`'s local calendar day.
 * Returns null if the departure time has already passed.
 * If the requested lead time would fall in the past, clamps to 0 min (notify at departure).
 * @param {{ routeId: string, directionId: string, time: string, leadMinutes: number, nowDate: Date }} params
 */
export function createReminder({ routeId, directionId, time, leadMinutes, nowDate }) {
  const [hoursStr, minsStr] = time.split(':');
  const hours = Number(hoursStr);
  const mins = Number(minsStr);
  const departureDate = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
    hours,
    mins,
    0,
    0
  );
  const departureAtMs = departureDate.getTime();
  const nowMs = nowDate.getTime();

  if (departureAtMs <= nowMs) {
    return null;
  }

  const requestedLead = Math.max(0, Number(leadMinutes) || 0);
  const rawNotifyAtMs = departureAtMs - requestedLead * 60 * 1000;
  const effectiveLeadMinutes = rawNotifyAtMs <= nowMs ? 0 : requestedLead;
  const notifyAtMs = rawNotifyAtMs <= nowMs ? departureAtMs : rawNotifyAtMs;

  const notifyDate = new Date(notifyAtMs);
  const notifyTime = `${String(notifyDate.getHours()).padStart(2, '0')}:${String(
    notifyDate.getMinutes()
  ).padStart(2, '0')}`;
  const dateKey = getLocalDateKey(nowDate);

  return {
    id: buildReminderId(dateKey, routeId, directionId, time),
    dateKey,
    routeId,
    directionId,
    time,
    notifyTime,
    leadMinutes: effectiveLeadMinutes,
    notifyAtMs,
    departureAtMs,
    triggered: false,
  };
}

/**
 * Drop reminders that are more than 1 minute past departure, or already triggered and past departure.
 * @param {Array<object>} reminders
 * @param {number} nowMs
 */
export function pruneReminders(reminders, nowMs) {
  return reminders.filter((r) => {
    if (nowMs > r.departureAtMs + 60_000) return false;
    if (r.triggered && nowMs > r.departureAtMs) return false;
    return true;
  });
}

/**
 * Return untriggered reminders whose notify window is active.
 * @param {Array<object>} reminders
 * @param {number} nowMs
 */
export function findDueReminders(reminders, nowMs) {
  return reminders.filter(
    (r) => !r.triggered && nowMs >= r.notifyAtMs && nowMs <= r.departureAtMs + 120_000
  );
}

/**
 * Calculate great-circle distance in meters between two WGS84 coordinates (Haversine formula).
 * @param {number} lat1
 * @param {number} lng1
 * @param {number} lat2
 * @param {number} lng2
 * @returns {number}
 */
export function calculateDistanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6_371_000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Estimate walking distance and time offline from straight-line distance.
 * Uses a 1.25x urban road/footbridge factor at 78 m/min (~4.7 km/h).
 * @param {number} straightMeters
 */
export function estimateWalkTime(straightMeters) {
  const safeStraight = Math.max(0, straightMeters);
  const isAtStop = safeStraight <= 60;
  const walkMeters = Math.round(safeStraight * 1.25);
  const walkMinutes = isAtStop ? 0 : Math.max(1, Math.ceil(walkMeters / 78));
  return {
    straightMeters: Math.round(safeStraight),
    walkMeters,
    walkMinutes,
    isAtStop,
  };
}

/**
 * Format distance cleanly in meters or kilometers.
 * @param {number} meters
 * @returns {string}
 */
export function formatDistance(meters) {
  const rounded = Math.round(Math.max(0, meters));
  if (rounded < 1000) return `${rounded} m`;
  return `${(rounded / 1000).toFixed(1)} km`;
}

/**
 * Find the closest stop and compute offline walk estimates for every stop in `stopsObj`.
 * @param {number} userLat
 * @param {number} userLng
 * @param {Record<string, { id: string, lat: number, lng: number }>} stopsObj
 */
export function findClosestStop(userLat, userLng, stopsObj) {
  const byStopId = {};
  let closest = null;

  for (const stop of Object.values(stopsObj)) {
    const dist = calculateDistanceMeters(userLat, userLng, stop.lat, stop.lng);
    const entry = {
      stop,
      ...estimateWalkTime(dist),
    };
    byStopId[stop.id] = entry;
    if (!closest || entry.straightMeters < closest.straightMeters) {
      closest = entry;
    }
  }

  return { closest, byStopId };
}

/**
 * Map a stop ID to its corresponding route tab and boarding direction.
 * Preserves the currently selected route when at Monte Vista (shared hub).
 * @param {string} stopId
 * @param {string} currentRouteId
 * @returns {{ routeId: string, directionId: string }}
 */
export function resolveRouteForStop(stopId, currentRouteId) {
  if (stopId === 'sunshine-city') {
    return { routeId: 'university', directionId: 'sc-to-mv' };
  }
  if (stopId === 'university-station') {
    return { routeId: 'university', directionId: 'uni-to-mv' };
  }
  if (stopId === 'diamond-hill') {
    return { routeId: 'diamond-hill', directionId: 'dh-to-mv' };
  }
  if (currentRouteId === 'diamond-hill') {
    return { routeId: 'diamond-hill', directionId: 'mv-to-dh' };
  }
  return { routeId: 'university', directionId: 'mv-to-uni' };
}

/**
 * Evaluate whether the user can comfortably catch the next departure given walking time.
 * @param {object} busState
 * @param {number} walkMinutes
 * @param {boolean} isAtStop
 * @param {Date} nowDate
 * @returns {{ status: 'no-bus' | 'at-stop' | 'plenty-time' | 'leave-now' | 'tight', leaveInMinutes: number | null, nextCatchableTime: string | null }}
 */
export function computeCatchability(busState, walkMinutes, isAtStop, nowDate) {
  if (!busState || busState.status !== 'upcoming') {
    return { status: 'no-bus', leaveInMinutes: null, nextCatchableTime: null };
  }
  if (isAtStop) {
    return { status: 'at-stop', leaveInMinutes: 0, nextCatchableTime: busState.nextTime };
  }

  const walkSeconds = Math.max(0, walkMinutes) * 60;
  const slackSeconds = busState.secondsUntil - walkSeconds;

  if (slackSeconds >= 180) {
    return {
      status: 'plenty-time',
      leaveInMinutes: Math.floor(slackSeconds / 60),
      nextCatchableTime: busState.nextTime,
    };
  }
  if (slackSeconds >= 0) {
    return {
      status: 'leave-now',
      leaveInMinutes: 0,
      nextCatchableTime: busState.nextTime,
    };
  }

  const nowSeconds =
    nowDate.getHours() * 3600 + nowDate.getMinutes() * 60 + nowDate.getSeconds();
  let nextCatchableTime = null;
  for (let i = busState.nextIndex + 1; i < busState.times.length; i += 1) {
    const candidate = busState.times[i];
    if (parseTimeToSeconds(candidate) - nowSeconds >= walkSeconds) {
      nextCatchableTime = candidate;
      break;
    }
  }

  return {
    status: 'tight',
    leaveInMinutes: null,
    nextCatchableTime,
  };
}
