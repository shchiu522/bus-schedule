import { ROUTES, NOTICES, I18N } from './schedules.js';
import {
  addMinutesToTime,
  computeBusState,
  formatClock,
  formatCountdown,
  formatNextServiceLabel,
  getDayLabelKeyForRoute,
  getDayOptionsForRoute,
  getDayTypeForDate,
} from './logic.js';

const STORAGE_KEYS = {
  routeId: 'mv_bus_route_id',
  directions: 'mv_bus_directions',
  lang: 'mv_bus_lang',
};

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

const state = {
  routeId: loadInitialRouteId(),
  directionByRoute: loadSavedDirections(),
  lang: loadInitialLang(),
  manualDayType: null, // null means Auto (follows current date)
  lastAutoDateKey: '',
  deferredPrompt: null,
};

const dom = {
  appTitle: document.getElementById('appTitle'),
  appSubtitle: document.getElementById('appSubtitle'),
  liveClock: document.getElementById('liveClock'),
  liveDay: document.getElementById('liveDay'),
  installBtn: document.getElementById('installBtn'),
  langBtn: document.getElementById('langBtn'),
  destTabs: document.getElementById('destTabs'),
  dayPills: document.getElementById('dayPills'),
  dayStatusPill: document.getElementById('dayStatusPill'),
  resetDayBtn: document.getElementById('resetDayBtn'),
  directionsHeading: document.getElementById('directionsHeading'),
  directionGrid: document.getElementById('directionGrid'),
  heroCard: document.getElementById('heroCard'),
  timetableCard: document.getElementById('timetableCard'),
  noticesSummary: document.getElementById('noticesSummary'),
  noticesBody: document.getElementById('noticesBody'),
  themeMeta: document.querySelector('meta[name="theme-color"]'),
};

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

function updateThemeColor(route) {
  const isDark =
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const color = isDark ? route.accent.dark : route.accent.light;
  if (dom.themeMeta) {
    dom.themeMeta.setAttribute('content', color);
  }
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
}

function renderDestinationTabs() {
  dom.destTabs.replaceChildren();
  for (const route of ROUTES) {
    const isSelected = route.id === state.routeId;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dest-tab';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(isSelected));
    btn.dataset.routeId = route.id;

    const title = document.createElement('span');
    title.className = 'dest-tab-title';
    title.textContent = route.tabName[state.lang];

    const sub = document.createElement('span');
    sub.className = 'dest-tab-sub';
    const otherLang = state.lang === 'en' ? 'zh' : 'en';
    sub.textContent = route.tabName[otherLang];

    btn.append(title, sub);
    btn.addEventListener('click', () => {
      state.routeId = route.id;
      try {
        localStorage.setItem(STORAGE_KEYS.routeId, route.id);
      } catch {
        // ignore
      }
      renderAll();
    });

    dom.destTabs.append(btn);
  }
}

function renderDayBar(route, now) {
  const t = I18N[state.lang];
  const activeDayType = getEffectiveDayType(now);
  const isManual = state.manualDayType !== null;

  dom.dayPills.replaceChildren();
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
    dom.dayPills.append(btn);
  }

  dom.dayStatusPill.textContent = isManual ? t.manualTag : t.autoTag;
  dom.dayStatusPill.classList.toggle('is-manual', isManual);
  dom.resetDayBtn.textContent = t.resetToday;
  dom.resetDayBtn.hidden = !isManual;
}

function renderDirectionCards(route, activeDirectionId, activeDayType, now) {
  const t = I18N[state.lang];
  dom.directionsHeading.textContent = t.directionsHeading;
  dom.directionGrid.replaceChildren();

  for (const dir of route.directions) {
    const dirState = computeBusState(route, dir.id, activeDayType, now);
    const isActive = dir.id === activeDirectionId;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `dir-card${isActive ? ' is-active' : ''}`;

    const head = document.createElement('div');
    head.className = 'dir-card-head';

    const name = document.createElement('span');
    name.className = 'dir-card-name';
    name.textContent = dir.label[state.lang];

    const nextBadge = document.createElement('span');
    nextBadge.className = 'dir-card-next';
    if (dirState.status === 'upcoming') {
      nextBadge.textContent = dirState.nextTime;
    } else if (dirState.status === 'ended') {
      nextBadge.textContent = t.endedLabel;
    } else {
      nextBadge.textContent = t.noServiceLabel;
    }

    head.append(name, nextBadge);

    const sub = document.createElement('span');
    sub.className = 'dir-card-sub';
    sub.textContent = dir.subtitle[state.lang];

    btn.append(head, sub);
    btn.addEventListener('click', () => {
      state.directionByRoute[route.id] = dir.id;
      try {
        localStorage.setItem(
          STORAGE_KEYS.directions,
          JSON.stringify(state.directionByRoute)
        );
      } catch {
        // ignore
      }
      renderAll();
    });

    dom.directionGrid.append(btn);
  }
}

function renderHeroCard(route, busState, activeDirectionId) {
  const t = I18N[state.lang];
  dom.heroCard.classList.toggle('is-urgent', busState.status === 'upcoming' && busState.isUrgent);
  const direction = route.directions.find(dir => dir.id === activeDirectionId);
  const heading = document.createElement('div');
  heading.className = 'hero-direction';
  heading.textContent = direction.label[state.lang];
  dom.heroCard.replaceChildren(heading);

  if (busState.status === 'no-service-day') {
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

  // Upcoming bus state
  const top = document.createElement('div');
  top.className = 'hero-top';

  const kicker = document.createElement('div');
  kicker.className = 'hero-kicker';
  kicker.textContent = t.nextBus;

  if (busState.isUrgent) {
    const urgent = document.createElement('span');
    urgent.className = 'urgent-pill';
    urgent.textContent = t.departingSoon;
    kicker.append(urgent);
  }
  top.append(kicker);

  if (busState.justDeparted) {
    const justLeft = document.createElement('span');
    justLeft.className = 'just-departed-pill';
    justLeft.textContent = `${t.justDeparted} (${busState.prevTime})`;
    top.append(justLeft);
  }

  const main = document.createElement('div');
  main.className = 'hero-main';

  const timeEl = document.createElement('div');
  timeEl.className = 'hero-time';
  timeEl.textContent = busState.nextTime;

  const countdownWrap = document.createElement('div');
  countdownWrap.className = 'hero-countdown-wrap';

  const countdownLabel = document.createElement('span');
  countdownLabel.className = 'hero-countdown-label';
  countdownLabel.textContent = t.inCountdown;

  const countdownEl = document.createElement('span');
  countdownEl.className = 'hero-countdown';
  countdownEl.textContent = formatCountdown(busState.secondsUntil, state.lang);

  countdownWrap.append(countdownLabel, countdownEl);
  main.append(timeEl, countdownWrap);

  const track = document.createElement('div');
  track.className = 'progress-track';
  const fill = document.createElement('div');
  fill.className = 'progress-fill';
  fill.style.width = `${Math.round(busState.progressRatio * 100)}%`;
  track.append(fill);

  const details = document.createElement('div');
  details.className = 'hero-details';

  const arrivals = busState.direction.estArrivals || [];
  if (arrivals.length > 0) {
    const estRow = document.createElement('div');
    estRow.className = 'est-row';

    const estLabel = document.createElement('span');
    estLabel.className = 'est-label';
    estLabel.textContent = t.estArrival;
    estRow.append(estLabel);

    for (const stop of arrivals) {
      const chip = document.createElement('span');
      chip.className = 'est-chip';
      const stopName = state.lang === 'zh' ? stop.stopZh : stop.stopEn;
      chip.textContent = `${stopName} ~${addMinutesToTime(
        busState.nextTime,
        stop.offsetMin
      )}`;
      estRow.append(chip);
    }
    details.append(estRow);
  }

  const followingRow = document.createElement('div');
  followingRow.className = 'following-row';

  const followingLabel = document.createElement('span');
  followingLabel.className = 'following-label';
  followingLabel.textContent = t.followingBuses;
  followingRow.append(followingLabel);

  if (busState.upcomingTimes.length > 0) {
    for (const time of busState.upcomingTimes) {
      const chip = document.createElement('span');
      chip.className = 'following-chip';
      chip.textContent = time;
      followingRow.append(chip);
    }
  } else {
    const none = document.createElement('span');
    none.className = 'following-empty';
    none.textContent = t.noMoreFollowing;
    followingRow.append(none);
  }

  details.append(followingRow);
  dom.heroCard.append(top, main, track, details);
}

function renderTimetable(route, busState, activeDayType) {
  const t = I18N[state.lang];
  dom.timetableCard.replaceChildren();

  const header = document.createElement('div');
  header.className = 'timetable-header';

  const title = document.createElement('h3');
  title.className = 'timetable-title';
  const dayLabelKey = getDayLabelKeyForRoute(route, activeDayType);
  title.textContent = `${t.fullTimetable} · ${t.dayTypes[dayLabelKey]}`;

  const count = document.createElement('span');
  count.className = 'timetable-count';
  count.textContent = `${busState.times.length} ${t.tripsCount}`;

  header.append(title, count);
  dom.timetableCard.append(header);

  if (busState.times.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'timetable-empty';
    empty.textContent = t.monFriOnlyNote;
    dom.timetableCard.append(empty);
    return;
  }

  const amItems = [];
  const pmItems = [];
  busState.times.forEach((time, idx) => {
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
      const cell = document.createElement('div');
      cell.className = 'time-cell';

      const isPast =
        busState.status === 'ended' ||
        (busState.status === 'upcoming' && item.idx < busState.nextIndex);
      const isNext = busState.status === 'upcoming' && item.idx === busState.nextIndex;

      if (isPast) cell.classList.add('is-past');
      if (isNext) cell.classList.add('is-next');

      cell.textContent = item.time;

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
  renderDayBar(route, now);
  renderDirectionCards(route, activeDirectionId, activeDayType, now);
  renderHeroCard(route, busState, activeDirectionId);
  renderTimetable(route, busState, activeDayType);
  renderNotices();
}

// Event Listeners
dom.langBtn.addEventListener('click', () => {
  state.lang = state.lang === 'en' ? 'zh' : 'en';
  try {
    localStorage.setItem(STORAGE_KEYS.lang, state.lang);
  } catch {
    // ignore
  }
  renderAll();
});

dom.resetDayBtn.addEventListener('click', () => {
  state.manualDayType = null;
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

// Initial render + 1-second live tick
renderAll();
window.setInterval(renderAll, 1000);
