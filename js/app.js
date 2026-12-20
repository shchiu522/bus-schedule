import { STOPS, ROUTES, NOTICES, I18N } from './schedules.js';
import {
  addMinutesToTime,
  buildReminderId,
  computeBusState,
  computeCatchability,
  createReminder,
  findClosestStop,
  findDueReminders,
  formatClock,
  formatCountdown,
  formatDistance,
  formatNextServiceLabel,
  getDayLabelKeyForRoute,
  getDayOptionsForRoute,
  getDayTypeForDate,
  getLocalDateKey,
  pruneReminders,
  resolveRouteForStop,
} from './logic.js';

const STORAGE_KEYS = {
  routeId: 'mv_bus_route_id',
  directions: 'mv_bus_directions',
  lang: 'mv_bus_lang',
  reminders: 'mv_bus_reminders',
  theme: 'mv_bus_theme',
};

const REMINDER_LEAD_MINUTES = 5;

function loadSavedDirections() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.directions);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function loadInitialLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.lang);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    // ignore storage errors
  }
  const navLang = (navigator.language || '').toLowerCase();
  return navLang.startsWith('zh') ? 'zh' : 'en';
}

function loadInitialRouteId() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.routeId);
    if (ROUTES.some((r) => r.id === saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return ROUTES[0].id;
}

function loadSavedReminders() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.reminders);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return pruneReminders(parsed, Date.now());
  } catch {
    return [];
  }
}

function loadInitialTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.theme);
    if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved;
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

const state = {
  routeId: loadInitialRouteId(),
  directionByRoute: loadSavedDirections(),
  lang: loadInitialLang(),
  themeMode: loadInitialTheme(), // 'auto' | 'light' | 'dark'
  manualDayType: null, // null means Auto (follows current date)
  hidePast: true,
  lastAutoDateKey: '',
  deferredPrompt: null,
  reminders: loadSavedReminders(),
  location: {
    status: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
    coords: null,
    closest: null,
    byStopId: null,
    errorKey: null,
  },
};

const dom = {
  appTitle: document.getElementById('appTitle'),
  appSubtitle: document.getElementById('appSubtitle'),
  liveClock: document.getElementById('liveClock'),
  liveDay: document.getElementById('liveDay'),
  locateBtn: document.getElementById('locateBtn'),
  installBtn: document.getElementById('installBtn'),
  themeBtn: document.getElementById('themeBtn'),
  langBtn: document.getElementById('langBtn'),
  destTabs: document.getElementById('destTabs'),
  dockTabs: document.getElementById('dockTabs'),
  dockLocateBtn: document.getElementById('dockLocateBtn'),
  manualDayBanner: document.getElementById('manualDayBanner'),
  heroCard: document.getElementById('heroCard'),
  timetableCard: document.getElementById('timetableCard'),
  noticesSummary: document.getElementById('noticesSummary'),
  noticesBody: document.getElementById('noticesBody'),
  toastContainer: document.getElementById('toastContainer'),
  themeMeta: document.querySelector('meta[name="theme-color"]'),
};

function saveReminders() {
  try {
    localStorage.setItem(STORAGE_KEYS.reminders, JSON.stringify(state.reminders));
  } catch {
    // ignore storage errors
  }
}

function formatTemplate(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] !== undefined ? String(vars[key]) : ''
  );
}

function createBellIcon(filled = false, size = 14) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', filled ? 'currentColor' : 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9');
  const clapper = document.createElementNS(ns, 'path');
  clapper.setAttribute('d', 'M13.73 21a2 2 0 0 1-3.46 0');
  svg.append(path, clapper);
  return svg;
}

function showToast(message, { isAlert = false, durationMs = 3500 } = {}) {
  if (!dom.toastContainer) return;
  const toast = document.createElement('div');
  toast.className = `toast${isAlert ? ' is-alert' : ''}`;
  toast.setAttribute('role', isAlert ? 'alert' : 'status');
  toast.textContent = message;
  dom.toastContainer.append(toast);

  window.setTimeout(() => {
    toast.classList.add('is-leaving');
    window.setTimeout(() => toast.remove(), 220);
  }, durationMs);
}

function getReminderForSlot(dateKey, routeId, directionId, time) {
  const id = buildReminderId(dateKey, routeId, directionId, time);
  return state.reminders.find((r) => r.id === id) || null;
}

function removeReminderById(id) {
  const target = state.reminders.find((r) => r.id === id);
  if (!target) return;
  state.reminders = state.reminders.filter((r) => r.id !== id);
  saveReminders();
  const t = I18N[state.lang];
  showToast(formatTemplate(t.reminderCancelledToast, { time: target.time }));
  renderAll();
}

async function toggleReminder(route, direction, time) {
  const now = new Date();
  const t = I18N[state.lang];
  const todayKey = getLocalDateKey(now);
  const existing = getReminderForSlot(todayKey, route.id, direction.id, time);

  if (existing) {
    state.reminders = state.reminders.filter((r) => r.id !== existing.id);
    saveReminders();
    showToast(formatTemplate(t.reminderCancelledToast, { time }));
    renderAll();
    return;
  }

  if ('Notification' in window && Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch {
      // Fall back to in-app alert toast if prompt fails
    }
  }

  const reminder = createReminder({
    routeId: route.id,
    directionId: direction.id,
    time,
    leadMinutes: REMINDER_LEAD_MINUTES,
    nowDate: new Date(),
  });
  if (!reminder) return;

  state.reminders.push(reminder);
  state.reminders.sort((a, b) => a.notifyAtMs - b.notifyAtMs);
  saveReminders();

  const msg =
    reminder.leadMinutes === 0
      ? formatTemplate(t.reminderSetClampedToast, { time: reminder.time })
      : formatTemplate(t.reminderSetToast, {
          time: reminder.time,
          notifyTime: reminder.notifyTime,
        });
  showToast(msg);
  renderAll();
}

function getDirectionLabelByIds(routeId, directionId) {
  const route = ROUTES.find((r) => r.id === routeId);
  const direction = route?.directions.find((d) => d.id === directionId);
  return direction ? direction.label[state.lang] : '';
}

function deliverSystemNotification(title, body, tag) {
  const options = {
    body,
    tag,
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    renotify: true,
    data: { url: './' },
  };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready
      .then((reg) => reg.showNotification(title, options))
      .catch(() => {
        try {
          new Notification(title, options);
        } catch {
          // ignore if Notification constructor is unavailable
        }
      });
    return;
  }

  try {
    new Notification(title, options);
  } catch {
    // ignore
  }
}

function checkDueReminders(now) {
  const nowMs = now.getTime();
  const pruned = pruneReminders(state.reminders, nowMs);
  let changed = pruned.length !== state.reminders.length;
  state.reminders = pruned;

  const due = findDueReminders(state.reminders, nowMs);
  if (due.length > 0) {
    const t = I18N[state.lang];
    for (const reminder of due) {
      reminder.triggered = true;
      changed = true;

      const directionLabel = getDirectionLabelByIds(reminder.routeId, reminder.directionId);
      const body =
        reminder.leadMinutes > 0
          ? formatTemplate(t.notificationBodyLead, {
              direction: directionLabel,
              time: reminder.time,
              lead: reminder.leadMinutes,
            })
          : formatTemplate(t.notificationBodyNow, {
              direction: directionLabel,
              time: reminder.time,
            });

      showToast(`${t.notificationTitle}: ${body}`, { isAlert: true, durationMs: 6500 });
      if (typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate([180, 80, 180]);
        } catch {
          // ignore
        }
      }
      if ('Notification' in window && Notification.permission === 'granted') {
        deliverSystemNotification(t.notificationTitle, body, reminder.id);
      }
    }
  }

  if (changed) {
    saveReminders();
  }
}

function getActiveRoute() {
  return ROUTES.find((r) => r.id === state.routeId) || ROUTES[0];
}

function getActiveDirectionId(route) {
  const saved = state.directionByRoute[route.id];
  if (saved && route.directions.some((d) => d.id === saved)) {
    return saved;
  }
  return route.directions[0].id;
}

function getEffectiveDayType(now) {
  return state.manualDayType || getDayTypeForDate(now);
}

function getThemeModeLabel(mode, t) {
  if (mode === 'light') return t.themeLight;
  if (mode === 'dark') return t.themeDark;
  return t.themeAuto;
}

function createThemeIcon(mode, size = 15) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  if (mode === 'light') {
    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', '12');
    circle.setAttribute('cy', '12');
    circle.setAttribute('r', '4');
    svg.append(circle);
    const rays = [
      ['12', '2', '12', '4'],
      ['12', '20', '12', '22'],
      ['4.93', '4.93', '6.34', '6.34'],
      ['17.66', '17.66', '19.07', '19.07'],
      ['2', '12', '4', '12'],
      ['20', '12', '22', '12'],
      ['4.93', '19.07', '6.34', '17.66'],
      ['17.66', '6.34', '19.07', '4.93'],
    ];
    for (const [x1, y1, x2, y2] of rays) {
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', x1);
      line.setAttribute('y1', y1);
      line.setAttribute('x2', x2);
      line.setAttribute('y2', y2);
      svg.append(line);
    }
  } else if (mode === 'dark') {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z');
    svg.append(path);
  } else {
    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', '12');
    circle.setAttribute('cy', '12');
    circle.setAttribute('r', '9');
    const half = document.createElementNS(ns, 'path');
    half.setAttribute('d', 'M12 3a9 9 0 0 0 0 18z');
    half.setAttribute('fill', 'currentColor');
    half.setAttribute('stroke', 'none');
    svg.append(circle, half);
  }
  return svg;
}

function applyThemeMode() {
  if (state.themeMode === 'light' || state.themeMode === 'dark') {
    document.documentElement.dataset.theme = state.themeMode;
  } else {
    delete document.documentElement.dataset.theme;
  }
}

function updateThemeColor(route) {
  const prefersDark =
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark =
    state.themeMode === 'dark' || (state.themeMode === 'auto' && prefersDark);
  const color = isDark ? route.accent.dark : route.accent.light;
  if (dom.themeMeta) {
    dom.themeMeta.setAttribute('content', color);
  }
}

function createPinIcon(size = 14) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z');
  const circle = document.createElementNS(ns, 'circle');
  circle.setAttribute('cx', '12');
  circle.setAttribute('cy', '10');
  circle.setAttribute('r', '3');
  svg.append(path, circle);
  return svg;
}

function switchToStop(stopId, { showFeedback = false } = {}) {
  const target = resolveRouteForStop(stopId, state.routeId);
  state.routeId = target.routeId;
  state.directionByRoute[target.routeId] = target.directionId;
  try {
    localStorage.setItem(STORAGE_KEYS.routeId, target.routeId);
    localStorage.setItem(STORAGE_KEYS.directions, JSON.stringify(state.directionByRoute));
  } catch {
    // ignore storage errors
  }
  if (showFeedback && STOPS[stopId]) {
    const t = I18N[state.lang];
    showToast(formatTemplate(t.switchedStopToast, { stop: STOPS[stopId].name[state.lang] }));
  }
}

function requestUserLocation({ autoSwitch = true, silent = false } = {}) {
  const t = I18N[state.lang];
  if (!('geolocation' in navigator)) {
    if (!silent) {
      state.location = {
        status: 'error',
        coords: null,
        closest: null,
        byStopId: null,
        errorKey: 'geoUnsupported',
      };
      showToast(t.geoUnsupported);
      renderAll();
    }
    return;
  }

  if (!silent) {
    state.location = {
      ...state.location,
      status: 'loading',
      errorKey: null,
    };
    renderAll();
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      const { closest, byStopId } = findClosestStop(latitude, longitude, STOPS);
      state.location = {
        status: 'ready',
        coords: { lat: latitude, lng: longitude },
        closest,
        byStopId,
        errorKey: null,
      };
      if (autoSwitch && closest) {
        switchToStop(closest.stop.id, { showFeedback: !silent });
      }
      renderAll();
    },
    (err) => {
      if (silent) {
        state.location = {
          status: 'idle',
          coords: null,
          closest: null,
          byStopId: null,
          errorKey: null,
        };
        return;
      }
      const errorKey = err && err.code === 1 ? 'geoDenied' : 'geoUnavailable';
      state.location = {
        status: 'error',
        coords: null,
        closest: null,
        byStopId: null,
        errorKey,
      };
      showToast(I18N[state.lang][errorKey]);
      renderAll();
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 30000,
    }
  );
}

function createRouteIcon(routeId, size = 16) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  if (routeId === 'diamond-hill') {
    const diamond = document.createElementNS(ns, 'polygon');
    diamond.setAttribute('points', '12 3 21 10 12 21 3 10 12 3');
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', '3');
    line.setAttribute('y1', '10');
    line.setAttribute('x2', '21');
    line.setAttribute('y2', '10');
    svg.append(diamond, line);
  } else {
    const cap = document.createElementNS(ns, 'path');
    cap.setAttribute('d', 'M2 10l10-5 10 5-10 5-10-5z');
    const base = document.createElementNS(ns, 'path');
    base.setAttribute('d', 'M6 12v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5');
    svg.append(cap, base);
  }
  return svg;
}

function syncLocateButton(btn, isLoading, isActive, t, { iconSize = 13, showLabel = true } = {}) {
  if (!btn) return;
  btn.classList.toggle('is-active', isActive);
  btn.classList.toggle('is-loading', isLoading);
  btn.disabled = isLoading;
  btn.setAttribute('aria-label', isLoading ? t.locatingBtn : t.locateBtn);
  btn.setAttribute('aria-pressed', String(isActive));
  btn.replaceChildren(createPinIcon(iconSize));
  if (showLabel) {
    const label = document.createElement('span');
    label.textContent = isLoading ? t.locatingBtn : t.locateBtn;
    btn.append(label);
  }
}

function buildHeroLocationStrip(route, busState, now) {
  const t = I18N[state.lang];
  const loc = state.location;

  if (loc.status === 'idle') {
    return null;
  }

  const strip = document.createElement('div');
  strip.className = 'hero-location-strip';
  strip.setAttribute('aria-live', 'polite');

  if (loc.status === 'loading') {
    strip.classList.add('is-loading');
    const row = document.createElement('div');
    row.className = 'hero-loc-status';
    row.append(createPinIcon(14));
    const text = document.createElement('span');
    text.textContent = t.locatingBtn;
    row.append(text);
    strip.append(row);
    return strip;
  }

  if (loc.status === 'error') {
    strip.classList.add('is-error');
    const row = document.createElement('div');
    row.className = 'hero-loc-error-row';
    const msg = document.createElement('span');
    msg.className = 'hero-loc-error-text';
    msg.textContent = t[loc.errorKey] || t.geoUnavailable;

    const actions = document.createElement('div');
    actions.className = 'hero-loc-actions';

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'hero-loc-btn is-primary';
    retryBtn.textContent = t.retryLocation;
    retryBtn.addEventListener('click', () => requestUserLocation({ autoSwitch: true }));

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'hero-loc-btn is-dismiss';
    dismissBtn.setAttribute('aria-label', t.dismissLocation);
    dismissBtn.textContent = '×';
    dismissBtn.addEventListener('click', () => {
      state.location = { status: 'idle', coords: null, closest: null, byStopId: null, errorKey: null };
      renderAll();
    });

    actions.append(retryBtn, dismissBtn);
    row.append(msg, actions);
    strip.append(row);
    return strip;
  }

  // status === 'ready'
  const activeStopId = busState.direction.stopId;
  const stopInfo = (loc.byStopId && loc.byStopId[activeStopId]) || loc.closest;
  if (!stopInfo) return null;

  const isClosest = loc.closest && stopInfo.stop.id === loc.closest.stop.id;
  const topRow = document.createElement('div');
  topRow.className = 'hero-loc-top';

  const info = document.createElement('div');
  info.className = 'hero-loc-info';

  const catchability = computeCatchability(busState, stopInfo.walkMinutes, stopInfo.isAtStop, now);
  if (catchability.status !== 'no-bus') {
    const pacing = document.createElement('span');
    pacing.className = 'hero-pacing-pill';
    if (catchability.status === 'at-stop') {
      pacing.classList.add('is-at-stop');
      pacing.textContent = t.atStopBadge;
    } else if (catchability.status === 'plenty-time') {
      pacing.classList.add('is-calm');
      pacing.textContent = formatTemplate(t.plentyTimeText, {
        min: catchability.leaveInMinutes,
      });
    } else if (catchability.status === 'leave-now') {
      pacing.classList.add('is-leave-now');
      pacing.textContent = formatTemplate(t.leaveNowText, { time: busState.nextTime });
    } else {
      pacing.classList.add('is-tight');
      pacing.textContent = catchability.nextCatchableTime
        ? formatTemplate(t.tightWithNextText, {
            time: busState.nextTime,
            next: catchability.nextCatchableTime,
          })
        : formatTemplate(t.tightNoNextText, { time: busState.nextTime });
    }
    info.append(pacing);
  }

  const meta = document.createElement('span');
  meta.className = 'hero-loc-meta';
  const walkLabel = stopInfo.isAtStop
    ? t.atStopBadge
    : formatTemplate(t.walkTimeText, { min: stopInfo.walkMinutes });
  const stopTag = isClosest ? t.closestStopTag : t.selectedStopTag;
  meta.append(createPinIcon(12));
  const metaText = document.createElement('span');
  metaText.textContent =
    catchability.status === 'at-stop'
      ? `${stopTag}: ${stopInfo.stop.name[state.lang]} · ${formatDistance(stopInfo.walkMeters)}`
      : `${stopInfo.stop.name[state.lang]} · ${formatDistance(stopInfo.walkMeters)} · ${walkLabel}`;
  meta.append(metaText);
  info.append(meta);

  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.className = 'hero-loc-btn is-dismiss';
  dismissBtn.setAttribute('aria-label', t.dismissLocation);
  dismissBtn.textContent = '×';
  dismissBtn.addEventListener('click', () => {
    state.location = { status: 'idle', coords: null, closest: null, byStopId: null, errorKey: null };
    renderAll();
  });

  topRow.append(info, dismissBtn);
  strip.append(topRow);

  const actionsRow = document.createElement('div');
  actionsRow.className = 'hero-loc-actions';

  if (!isClosest && loc.closest) {
    const switchBtn = document.createElement('button');
    switchBtn.type = 'button';
    switchBtn.className = 'hero-loc-btn is-primary';
    switchBtn.textContent = formatTemplate(t.switchToClosest, {
      stop: loc.closest.stop.name[state.lang],
    });
    switchBtn.addEventListener('click', () => {
      switchToStop(loc.closest.stop.id, { showFeedback: true });
      renderAll();
    });
    actionsRow.append(switchBtn);
  }

  const mapsLink = document.createElement('a');
  mapsLink.className = 'hero-loc-btn';
  mapsLink.href = `https://www.google.com/maps/dir/?api=1&destination=${stopInfo.stop.lat},${stopInfo.stop.lng}&travelmode=walking`;
  mapsLink.target = '_blank';
  mapsLink.rel = 'noopener noreferrer';
  mapsLink.textContent = t.openMaps;

  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'hero-loc-btn';
  refreshBtn.textContent = t.refreshLocation;
  refreshBtn.addEventListener('click', () => requestUserLocation({ autoSwitch: true }));

  actionsRow.append(mapsLink, refreshBtn);
  strip.append(actionsRow);

  return strip;
}

function renderHeader(now) {
  const t = I18N[state.lang];
  document.documentElement.lang = state.lang === 'zh' ? 'zh-Hant' : 'en';
  dom.appTitle.textContent = t.appTitle;
  dom.appSubtitle.textContent = t.appSubtitle;
  dom.langBtn.textContent = t.langToggle;
  dom.installBtn.textContent = t.installApp;
  dom.liveClock.textContent = formatClock(now);
  dom.liveDay.textContent = t.weekdaysShort[now.getDay()];

  const isLoading = state.location.status === 'loading';
  const isActive = state.location.status === 'ready';
  syncLocateButton(dom.locateBtn, isLoading, isActive, t, { iconSize: 13, showLabel: true });
  syncLocateButton(dom.dockLocateBtn, isLoading, isActive, t, { iconSize: 17, showLabel: false });

  if (dom.themeBtn) {
    const modeLabel = getThemeModeLabel(state.themeMode, t);
    const aria = formatTemplate(t.themeSwitchLabel, { mode: modeLabel });
    dom.themeBtn.setAttribute('aria-label', aria);
    dom.themeBtn.setAttribute('title', aria);
    dom.themeBtn.replaceChildren(createThemeIcon(state.themeMode, 15));
  }
}

function selectRoute(routeId) {
  state.routeId = routeId;
  try {
    localStorage.setItem(STORAGE_KEYS.routeId, routeId);
  } catch {
    // ignore
  }
  renderAll();
}

function renderDestinationTabs() {
  if (dom.destTabs) {
    dom.destTabs.replaceChildren();
    for (const route of ROUTES) {
      const isSelected = route.id === state.routeId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dest-tab';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(isSelected));
      btn.dataset.routeId = route.id;

      const dot = document.createElement('span');
      dot.className = `dest-tab-dot dest-dot-${route.id}`;
      dot.setAttribute('aria-hidden', 'true');

      const title = document.createElement('span');
      title.className = 'dest-tab-title';
      title.textContent = route.tabName[state.lang];

      btn.append(dot, title);
      btn.addEventListener('click', () => selectRoute(route.id));
      dom.destTabs.append(btn);
    }
  }

  if (dom.dockTabs) {
    dom.dockTabs.replaceChildren();
    for (const route of ROUTES) {
      const isSelected = route.id === state.routeId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `dock-tab${isSelected ? ' is-active' : ''}`;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(isSelected));
      btn.setAttribute('aria-label', route.tabName[state.lang]);
      btn.dataset.routeId = route.id;

      const label = document.createElement('span');
      label.className = 'dock-tab-label';
      label.textContent = (route.shortTabName || route.tabName)[state.lang];

      btn.append(createRouteIcon(route.id, 17), label);
      btn.addEventListener('click', () => selectRoute(route.id));
      dom.dockTabs.append(btn);
    }
  }
}

function renderManualDayBanner(route, now) {
  if (!dom.manualDayBanner) return;
  const isManual = state.manualDayType !== null;
  if (!isManual) {
    dom.manualDayBanner.hidden = true;
    dom.manualDayBanner.replaceChildren();
    return;
  }

  const t = I18N[state.lang];
  const activeDayType = getEffectiveDayType(now);
  const dayLabelKey = getDayLabelKeyForRoute(route, activeDayType);

  dom.manualDayBanner.hidden = false;
  dom.manualDayBanner.replaceChildren();

  const text = document.createElement('span');
  text.className = 'manual-day-text';
  text.textContent = formatTemplate(t.viewingManualDay, {
    day: t.dayTypes[dayLabelKey],
  });

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'reset-btn';
  resetBtn.textContent = t.resetToday;
  resetBtn.addEventListener('click', () => {
    state.manualDayType = null;
    renderAll();
  });

  dom.manualDayBanner.append(text, resetBtn);
}

function buildHeroDirBar(route, activeDirectionId, activeDayType, now) {
  const t = I18N[state.lang];
  const wrap = document.createElement('div');
  wrap.className = 'hero-dir-section';

  const bar = document.createElement('div');
  bar.className = 'hero-dir-bar';
  bar.style.gridTemplateColumns = `repeat(${route.directions.length}, minmax(0, 1fr))`;
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', t.directionsHeading);

  for (const dir of route.directions) {
    const dirState = computeBusState(route, dir.id, activeDayType, now);
    const isActive = dir.id === activeDirectionId;

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = `hero-dir-pill${isActive ? ' is-active' : ''}`;
    pill.setAttribute('aria-pressed', String(isActive));

    const name = document.createElement('span');
    name.className = 'hero-dir-name';
    name.textContent = dir.shortLabel[state.lang];

    const next = document.createElement('span');
    next.className = 'hero-dir-time';
    if (dirState.status === 'upcoming') {
      next.textContent = dirState.nextTime;
    } else if (dirState.status === 'ended') {
      next.textContent = t.endedLabel;
    } else {
      next.textContent = t.noServiceLabel;
    }

    pill.append(name, next);
    pill.addEventListener('click', () => {
      state.directionByRoute[route.id] = dir.id;
      try {
        localStorage.setItem(STORAGE_KEYS.directions, JSON.stringify(state.directionByRoute));
      } catch {
        // ignore
      }
      renderAll();
    });

    bar.append(pill);
  }

  const activeDir = route.directions.find((d) => d.id === activeDirectionId) || route.directions[0];
  const meta = document.createElement('div');
  meta.className = 'hero-dir-meta';

  const routeLabel = document.createElement('span');
  routeLabel.className = 'hero-dir-route';
  routeLabel.textContent = activeDir.label[state.lang];

  const subLabel = document.createElement('span');
  subLabel.className = 'hero-dir-sub';
  subLabel.textContent = activeDir.subtitle[state.lang];

  meta.append(routeLabel, subLabel);
  wrap.append(bar, meta);
  return wrap;
}

function buildHeroTimeline(route, busState) {
  const t = I18N[state.lang];
  const direction = busState.direction;
  const arrivals = direction.estArrivals || [];

  const nodes = [
    {
      name: direction.boarding[state.lang],
      time: busState.nextTime,
      isOrigin: true,
    },
  ];

  let connectorTag = '';
  if (arrivals.length > 0) {
    for (const stop of arrivals) {
      nodes.push({
        name: state.lang === 'zh' ? stop.stopZh : stop.stopEn,
        time: `~${addMinutesToTime(busState.nextTime, stop.offsetMin)}`,
        isOrigin: false,
      });
    }
  } else {
    const destStopId =
      direction.stopId === 'diamond-hill' ? 'monte-vista' : 'diamond-hill';
    const destStop = STOPS[destStopId];
    if (destStop) {
      nodes.push({
        name: destStop.name[state.lang],
        time: '',
        isOrigin: false,
      });
      connectorTag = t.directLabel;
    }
  }

  if (nodes.length < 2) return null;

  const timeline = document.createElement('div');
  timeline.className = 'hero-timeline';

  nodes.forEach((node, index) => {
    const stopEl = document.createElement('div');
    stopEl.className = `timeline-node${node.isOrigin ? ' is-origin' : ''}${
      index === nodes.length - 1 ? ' is-dest' : ''
    }`;

    const dot = document.createElement('span');
    dot.className = 'timeline-dot';
    dot.setAttribute('aria-hidden', 'true');

    const nameEl = document.createElement('span');
    nameEl.className = 'timeline-name';
    nameEl.textContent = node.name;

    stopEl.append(dot, nameEl);

    if (node.time) {
      const timeEl = document.createElement('span');
      timeEl.className = 'timeline-time';
      timeEl.textContent = node.time;
      stopEl.append(timeEl);
    }

    timeline.append(stopEl);

    if (index < nodes.length - 1) {
      const conn = document.createElement('div');
      conn.className = 'timeline-connector';
      if (connectorTag) {
        const tag = document.createElement('span');
        tag.className = 'timeline-tag';
        tag.textContent = connectorTag;
        conn.append(tag);
      }
      timeline.append(conn);
    }
  });

  return timeline;
}

function renderHeroCard(route, busState, activeDirectionId, activeDayType, now) {
  const t = I18N[state.lang];
  dom.heroCard.classList.toggle('is-urgent', busState.status === 'upcoming' && busState.isUrgent);
  dom.heroCard.replaceChildren(buildHeroDirBar(route, activeDirectionId, activeDayType, now));

  const locStrip = buildHeroLocationStrip(route, busState, now);

  if (busState.status === 'no-service-day') {
    if (locStrip) dom.heroCard.append(locStrip);

    const wrap = document.createElement('div');
    wrap.className = 'hero-empty';

    const title = document.createElement('h2');
    title.className = 'hero-empty-title';
    title.textContent = t.noServiceToday;

    const desc = document.createElement('p');
    desc.className = 'hero-empty-desc';
    desc.textContent = t.monFriOnlyNote;

    wrap.append(title, desc);

    if (busState.nextServiceInfo) {
      const nextService = document.createElement('div');
      nextService.className = 'hero-next-service';
      nextService.textContent = `${t.nextServiceLabel} ${formatNextServiceLabel(
        busState.nextServiceInfo,
        state.lang
      )}`;
      wrap.append(nextService);
    }

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'hero-action-btn';
    actionBtn.textContent = t.viewWeekdaySchedule;
    actionBtn.addEventListener('click', () => {
      state.manualDayType = 'weekday';
      renderAll();
    });
    wrap.append(actionBtn);

    dom.heroCard.append(wrap);
    return;
  }

  if (busState.status === 'ended') {
    if (locStrip) dom.heroCard.append(locStrip);

    const wrap = document.createElement('div');
    wrap.className = 'hero-empty';

    const title = document.createElement('h2');
    title.className = 'hero-empty-title';
    title.textContent = t.serviceEnded;

    const desc = document.createElement('p');
    desc.className = 'hero-empty-desc';
    desc.textContent = `${t.lastBusWas} ${busState.lastTime}`;

    wrap.append(title, desc);

    if (busState.nextServiceInfo) {
      const nextService = document.createElement('div');
      nextService.className = 'hero-next-service';
      nextService.textContent = `${t.nextServiceLabel} ${formatNextServiceLabel(
        busState.nextServiceInfo,
        state.lang
      )}`;
      wrap.append(nextService);
    }

    dom.heroCard.append(wrap);
    return;
  }

  // Upcoming bus state — Countdown-First hierarchy
  const top = document.createElement('div');
  top.className = 'hero-top';

  const kicker = document.createElement('div');
  kicker.className = 'hero-kicker';

  const liveDot = document.createElement('span');
  liveDot.className = 'live-dot';
  liveDot.setAttribute('aria-hidden', 'true');
  kicker.append(liveDot);

  const kickerText = document.createElement('span');
  kickerText.textContent = t.nextBus;
  kicker.append(kickerText);

  if (busState.isUrgent) {
    const urgent = document.createElement('span');
    urgent.className = 'urgent-pill';
    urgent.textContent = t.departingSoon;
    kicker.append(urgent);
  }
  top.append(kicker);

  const topActions = document.createElement('div');
  topActions.className = 'hero-top-actions';

  if (busState.justDeparted) {
    const justLeft = document.createElement('span');
    justLeft.className = 'just-departed-pill';
    justLeft.textContent = `${t.justDeparted} (${busState.prevTime})`;
    topActions.append(justLeft);
  }

  const todayKey = getLocalDateKey(now);
  const isNextReminded = Boolean(
    getReminderForSlot(todayKey, route.id, busState.direction.id, busState.nextTime)
  );
  const notifyBtn = document.createElement('button');
  notifyBtn.type = 'button';
  notifyBtn.className = `hero-notify-btn${isNextReminded ? ' is-active' : ''}`;
  notifyBtn.setAttribute('aria-pressed', String(isNextReminded));
  notifyBtn.append(createBellIcon(isNextReminded, 14));
  const notifyLabel = document.createElement('span');
  notifyLabel.textContent = isNextReminded ? t.notifiedBtn : t.notifyBtn;
  notifyBtn.append(notifyLabel);
  notifyBtn.addEventListener('click', () => {
    toggleReminder(route, busState.direction, busState.nextTime);
  });
  topActions.append(notifyBtn);

  top.append(topActions);

  const main = document.createElement('div');
  main.className = 'hero-main';

  const countdownBlock = document.createElement('div');
  countdownBlock.className = 'hero-countdown-block';

  const countdownLabel = document.createElement('span');
  countdownLabel.className = 'hero-countdown-label';
  countdownLabel.textContent = t.inCountdown;

  const countdownEl = document.createElement('div');
  countdownEl.className = 'hero-countdown';
  countdownEl.textContent = formatCountdown(busState.secondsUntil, state.lang);

  countdownBlock.append(countdownLabel, countdownEl);

  const departBlock = document.createElement('div');
  departBlock.className = 'hero-depart-block';

  const departLabel = document.createElement('span');
  departLabel.className = 'hero-depart-label';
  departLabel.textContent = t.departsAt;

  const timeEl = document.createElement('div');
  timeEl.className = 'hero-time';
  timeEl.textContent = busState.nextTime;

  departBlock.append(departLabel, timeEl);
  main.append(countdownBlock, departBlock);

  const track = document.createElement('div');
  track.className = 'progress-track';
  const fill = document.createElement('div');
  fill.className = 'progress-fill';
  fill.style.width = `${Math.round(busState.progressRatio * 100)}%`;
  track.append(fill);

  dom.heroCard.append(top, main, track);

  if (locStrip) {
    dom.heroCard.append(locStrip);
  }

  const details = document.createElement('div');
  details.className = 'hero-details';

  const timeline = buildHeroTimeline(route, busState);
  if (timeline) {
    details.append(timeline);
  }

  const followingRow = document.createElement('div');
  followingRow.className = 'following-row';

  const followingLabel = document.createElement('span');
  followingLabel.className = 'following-label';
  followingLabel.textContent = t.followingBuses;
  followingRow.append(followingLabel);

  if (busState.upcomingTimes.length > 0) {
    for (const time of busState.upcomingTimes) {
      const isReminded = Boolean(
        getReminderForSlot(todayKey, route.id, busState.direction.id, time)
      );
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `following-chip${isReminded ? ' is-reminded' : ''}`;
      chip.setAttribute('aria-pressed', String(isReminded));
      const label = document.createElement('span');
      label.textContent = time;
      chip.append(label);
      if (isReminded) {
        chip.append(createBellIcon(true, 11));
      }
      chip.addEventListener('click', () => {
        toggleReminder(route, busState.direction, time);
      });
      followingRow.append(chip);
    }
  } else {
    const none = document.createElement('span');
    none.className = 'following-empty';
    none.textContent = t.noMoreFollowing;
    followingRow.append(none);
  }

  details.append(followingRow);
  dom.heroCard.append(details);
}

function renderTimetable(route, busState, activeDayType, now) {
  const t = I18N[state.lang];
  dom.timetableCard.replaceChildren();

  const header = document.createElement('div');
  header.className = 'timetable-header';

  const title = document.createElement('h3');
  title.className = 'timetable-title';
  title.textContent = t.fullTimetable;

  const count = document.createElement('span');
  count.className = 'timetable-count';
  count.textContent = `${busState.times.length} ${t.tripsCount}`;

  header.append(title, count);
  dom.timetableCard.append(header);

  // Integrated Day-Type Selector inside Timetable Card
  const dayBar = document.createElement('div');
  dayBar.className = 'timetable-day-bar';

  const dayPills = document.createElement('div');
  dayPills.className = 'day-pills';
  dayPills.setAttribute('role', 'group');
  dayPills.setAttribute('aria-label', t.fullTimetable);

  for (const option of getDayOptionsForRoute(route)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `day-pill${option.matches.includes(activeDayType) ? ' is-active' : ''}`;
    btn.textContent = t.dayTypes[option.labelKey];
    btn.addEventListener('click', () => {
      const todayType = getDayTypeForDate(new Date());
      state.manualDayType = option.matches.includes(todayType) ? null : option.value;
      renderAll();
    });
    dayPills.append(btn);
  }

  const dayMeta = document.createElement('div');
  dayMeta.className = 'day-meta';
  const isManual = state.manualDayType !== null;
  const statusTag = document.createElement('span');
  statusTag.className = `status-tag${isManual ? ' is-manual' : ''}`;
  statusTag.textContent = isManual ? t.manualTag : t.autoTag;
  dayMeta.append(statusTag);

  if (isManual) {
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'reset-btn';
    resetBtn.textContent = t.resetToday;
    resetBtn.addEventListener('click', () => {
      state.manualDayType = null;
      renderAll();
    });
    dayMeta.append(resetBtn);
  }

  dayBar.append(dayPills, dayMeta);
  dom.timetableCard.append(dayBar);

  if (busState.times.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'timetable-empty';
    empty.textContent = t.monFriOnlyNote;
    dom.timetableCard.append(empty);
    return;
  }

  const todayKey = getLocalDateKey(now);
  const pastCount = busState.status === 'upcoming' ? Math.max(0, busState.nextIndex) : 0;
  const shouldHidePast = state.hidePast && busState.status === 'upcoming' && pastCount > 0;

  // Reminder & Filter toolbar
  const toolbar = document.createElement('div');
  toolbar.className = 'reminder-toolbar';

  const hint = document.createElement('span');
  hint.className = 'reminder-hint';
  hint.append(createBellIcon(false, 13));
  const hintText = document.createElement('span');
  hintText.textContent = t.reminderHint;
  hint.append(hintText);
  toolbar.append(hint);

  if (pastCount > 0) {
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = `past-toggle-btn${shouldHidePast ? ' is-active' : ''}`;
    toggleBtn.setAttribute('aria-pressed', String(shouldHidePast));
    toggleBtn.textContent = shouldHidePast
      ? formatTemplate(t.showPastBtn, { count: pastCount })
      : t.hidePastBtn;
    toggleBtn.addEventListener('click', () => {
      state.hidePast = !state.hidePast;
      renderAll();
    });
    toolbar.append(toggleBtn);
  }

  dom.timetableCard.append(toolbar);

  // Permission notice when blocked or unsupported
  if (!('Notification' in window)) {
    const note = document.createElement('p');
    note.className = 'permission-note';
    note.textContent = t.permissionUnsupportedNote;
    dom.timetableCard.append(note);
  } else if (Notification.permission === 'denied') {
    const note = document.createElement('p');
    note.className = 'permission-note is-warning';
    note.textContent = t.permissionDeniedNote;
    dom.timetableCard.append(note);
  }

  // Active reminders summary
  if (state.reminders.length > 0) {
    const activeWrap = document.createElement('div');
    activeWrap.className = 'active-reminders';

    const activeLabel = document.createElement('div');
    activeLabel.className = 'active-reminders-title';
    activeLabel.textContent = `${t.activeRemindersHeading} (${state.reminders.length})`;
    activeWrap.append(activeLabel);

    const chipList = document.createElement('div');
    chipList.className = 'reminder-chip-list';

    for (const reminder of state.reminders) {
      const chip = document.createElement('div');
      chip.className = 'reminder-chip';

      const text = document.createElement('span');
      text.className = 'reminder-chip-text';
      const dirLabel = getDirectionLabelByIds(reminder.routeId, reminder.directionId);
      text.textContent = `${reminder.time} · ${dirLabel} (${t.alertAtPrefix} ${reminder.notifyTime})`;

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'reminder-remove-btn';
      removeBtn.setAttribute('aria-label', `${t.cancelReminder} ${reminder.time}`);
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => removeReminderById(reminder.id));

      chip.append(createBellIcon(true, 12), text, removeBtn);
      chipList.append(chip);
    }

    activeWrap.append(chipList);
    dom.timetableCard.append(activeWrap);
  }

  const amItems = [];
  const pmItems = [];
  busState.times.forEach((time, idx) => {
    if (shouldHidePast && idx < busState.nextIndex) return;
    const hour = Number(time.slice(0, 2));
    if (hour < 12) {
      amItems.push({ time, idx });
    } else {
      pmItems.push({ time, idx });
    }
  });

  const renderGroup = (label, items) => {
    if (items.length === 0) return;
    const group = document.createElement('div');
    group.className = 'timetable-group';

    const groupTitle = document.createElement('div');
    groupTitle.className = 'timetable-group-title';
    groupTitle.textContent = label;

    const grid = document.createElement('div');
    grid.className = 'time-grid';

    for (const item of items) {
      const isPast =
        busState.status === 'ended' ||
        (busState.status === 'upcoming' && item.idx < busState.nextIndex);
      const isNext = busState.status === 'upcoming' && item.idx === busState.nextIndex;
      const isReminded = Boolean(
        getReminderForSlot(todayKey, route.id, busState.direction.id, item.time)
      );

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'time-cell';

      if (isPast) {
        cell.classList.add('is-past');
        cell.disabled = true;
      } else {
        cell.setAttribute('aria-pressed', String(isReminded));
        cell.addEventListener('click', () => {
          toggleReminder(route, busState.direction, item.time);
        });
      }

      if (isNext) cell.classList.add('is-next');
      if (isReminded) cell.classList.add('is-reminded');

      const timeText = document.createElement('span');
      timeText.textContent = item.time;
      cell.append(timeText);

      if (isReminded) {
        const bellWrap = document.createElement('span');
        bellWrap.className = 'time-bell';
        bellWrap.append(createBellIcon(true, 11));
        cell.append(bellWrap);
      }

      if (isNext) {
        const badge = document.createElement('span');
        badge.className = 'time-next-badge';
        badge.textContent = t.nextPill;
        cell.append(badge);
      }

      grid.append(cell);
    }

    group.append(groupTitle, grid);
    dom.timetableCard.append(group);
  };

  renderGroup(t.morningSection, amItems);
  renderGroup(t.afternoonSection, pmItems);

  const note = document.createElement('p');
  note.className = 'travel-note';
  note.textContent = route.travelInfo[state.lang];
  dom.timetableCard.append(note);
}

function renderNotices() {
  const t = I18N[state.lang];
  dom.noticesSummary.textContent = t.noticesSummary;
  dom.noticesBody.replaceChildren();

  const list = document.createElement('ul');
  list.className = 'notices-list';
  for (const item of NOTICES.items[state.lang]) {
    const li = document.createElement('li');
    li.textContent = item;
    list.append(li);
  }

  const phoneRow = document.createElement('div');
  const phoneLabel = document.createElement('span');
  phoneLabel.textContent = `${t.controlRoomLabel} `;

  const link = document.createElement('a');
  link.className = 'control-room-link';
  link.href = `tel:${NOTICES.phoneTel}`;
  link.textContent = NOTICES.phone;

  phoneRow.append(phoneLabel, link);
  dom.noticesBody.append(list, phoneRow);
}

function renderAll() {
  const now = new Date();
  checkDueReminders(now);
  const dateKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  if (state.lastAutoDateKey && state.lastAutoDateKey !== dateKey) {
    // Roll over midnight cleanly when in auto mode
    state.lastAutoDateKey = dateKey;
  } else if (!state.lastAutoDateKey) {
    state.lastAutoDateKey = dateKey;
  }

  const route = getActiveRoute();
  document.body.setAttribute('data-route', route.id);
  updateThemeColor(route);

  const activeDirectionId = getActiveDirectionId(route);
  const activeDayType = getEffectiveDayType(now);
  const busState = computeBusState(route, activeDirectionId, activeDayType, now);

  renderHeader(now);
  renderDestinationTabs();
  renderManualDayBanner(route, now);
  renderHeroCard(route, busState, activeDirectionId, activeDayType, now);
  renderTimetable(route, busState, activeDayType, now);
  renderNotices();
}

// Event Listeners
if (dom.locateBtn) {
  dom.locateBtn.addEventListener('click', () => {
    requestUserLocation({ autoSwitch: true, silent: false });
  });
}

if (dom.dockLocateBtn) {
  dom.dockLocateBtn.addEventListener('click', () => {
    requestUserLocation({ autoSwitch: true, silent: false });
  });
}

if (dom.themeBtn) {
  dom.themeBtn.addEventListener('click', () => {
    const order = ['auto', 'light', 'dark'];
    const nextIdx = (order.indexOf(state.themeMode) + 1) % order.length;
    state.themeMode = order[nextIdx];
    try {
      localStorage.setItem(STORAGE_KEYS.theme, state.themeMode);
    } catch {
      // ignore storage errors
    }
    applyThemeMode();
    const t = I18N[state.lang];
    showToast(formatTemplate(t.themeToast, { mode: getThemeModeLabel(state.themeMode, t) }), {
      durationMs: 2200,
    });
    renderAll();
  });
}

dom.langBtn.addEventListener('click', () => {
  state.lang = state.lang === 'en' ? 'zh' : 'en';
  try {
    localStorage.setItem(STORAGE_KEYS.lang, state.lang);
  } catch {
    // ignore
  }
  renderAll();
});

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  state.deferredPrompt = event;
  dom.installBtn.hidden = false;
});

dom.installBtn.addEventListener('click', async () => {
  if (!state.deferredPrompt) return;
  state.deferredPrompt.prompt();
  try {
    await state.deferredPrompt.userChoice;
  } finally {
    state.deferredPrompt = null;
    dom.installBtn.hidden = true;
  }
});

window.addEventListener('appinstalled', () => {
  state.deferredPrompt = null;
  dom.installBtn.hidden = true;
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    renderAll();
  }
});

if (window.matchMedia) {
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  if (typeof darkQuery.addEventListener === 'function') {
    darkQuery.addEventListener('change', () => updateThemeColor(getActiveRoute()));
  }
}

// Register Service Worker
if ('serviceWorker' in navigator) {
  let refreshing = false;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Non-fatal if SW registration fails in unsupported contexts
    });
  });
}

// Silent auto-locate if permission was already granted previously
if (navigator.permissions && typeof navigator.permissions.query === 'function') {
  navigator.permissions
    .query({ name: 'geolocation' })
    .then((result) => {
      if (result.state === 'granted') {
        requestUserLocation({ autoSwitch: true, silent: true });
      }
    })
    .catch(() => {
      // Ignore Permissions API errors in browsers that don't support geolocation queries
    });
}

// Initial render + 1-second live tick
applyThemeMode();
renderAll();
window.setInterval(renderAll, 1000);
