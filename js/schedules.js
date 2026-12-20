/**
 * Monte Vista (翠擁華庭) Shuttle Bus Schedules
 * Effective Date: 2023-12-01
 */

const UNI_WEEKEND_MV_TO_UNI = [
  '07:25', '08:10', '08:25', '08:40', '08:55',
  '09:15', '09:35', '09:55', '10:15', '10:35', '10:55', '11:15', '11:35', '11:55',
  '12:15', '12:35', '12:55',
  '15:00', '15:20', '15:40', '16:00', '16:20', '16:40', '17:00', '17:15', '17:30',
  '17:45', '18:00', '18:15', '18:30', '18:45', '19:00', '19:15', '19:30', '19:45',
  '20:00', '20:15', '20:30', '20:45', '21:00', '21:20', '21:40',
];

const UNI_WEEKEND_UNI_TO_MV = [
  '07:45', '08:30', '08:45', '09:00', '09:15',
  '09:35', '09:55', '10:15', '10:35', '10:55', '11:15', '11:35', '11:55', '12:15',
  '12:35', '12:55', '13:15',
  '15:20', '15:40', '16:00', '16:20', '16:40', '17:00', '17:20', '17:35', '17:50',
  '18:05', '18:20', '18:35', '18:50', '19:05', '19:20', '19:35', '19:50', '20:05',
  '20:20', '20:35', '20:50', '21:05', '21:20', '21:40', '22:00',
];

const UNI_WEEKEND_SC_TO_MV = [
  '07:55', '08:40', '08:55', '09:10', '09:25',
  '09:45', '10:05', '10:25', '10:45', '11:05', '11:25', '11:45', '12:05', '12:25',
  '12:45', '13:05', '13:25',
  '15:30', '15:50', '16:10', '16:30', '16:50', '17:10', '17:30', '17:45', '18:00',
  '18:15', '18:30', '18:45', '19:00', '19:15', '19:30', '19:45', '20:00', '20:15',
  '20:30', '20:45', '21:00', '21:15', '21:30', '21:50', '22:10',
];

export const ROUTES = [
  {
    id: 'university',
    mergeWeekend: true,
    tabName: {
      en: 'University & Sunshine City',
      zh: '大學站 / 新港城',
    },
    title: {
      en: 'Sunshine City & University Station',
      zh: '新港城及大學線',
    },
    accent: {
      light: '#0f766e',
      lightSoft: 'rgba(15, 118, 110, 0.10)',
      lightBorder: 'rgba(15, 118, 110, 0.25)',
      dark: '#2dd4bf',
      darkSoft: 'rgba(45, 212, 191, 0.14)',
      darkBorder: 'rgba(45, 212, 191, 0.30)',
    },
    travelInfo: {
      en: 'Monte Vista ↔ Sunshine City ~6 min · Sunshine City ↔ University Stn ~10 min',
      zh: '翠擁華庭 ↔ 新港城 約6分鐘 · 新港城 ↔ 大學站 約10分鐘',
    },
    directions: [
      {
        id: 'mv-to-uni',
        label: {
          en: 'Monte Vista → University',
          zh: '翠擁華庭 → 大學站',
        },
        shortLabel: {
          en: 'To University',
          zh: '往大學站',
        },
        subtitle: {
          en: 'Via Sunshine City (drop-off only)',
          zh: '經新港城（只落客）',
        },
        boarding: {
          en: 'Monte Vista',
          zh: '翠擁華庭',
        },
        estArrivals: [
          { stopEn: 'Sunshine City', stopZh: '新港城', offsetMin: 6 },
          { stopEn: 'University Stn', stopZh: '大學站', offsetMin: 16 },
        ],
        schedules: {
          weekday: [
            '06:50', '07:10', '07:25', '07:40', '07:55', '08:10', '08:25', '08:40', '08:55',
            '09:15', '09:35', '09:55', '10:15', '10:35', '10:55', '11:15', '11:35', '11:55',
            '12:15', '12:35', '12:55',
            '15:00', '15:20', '15:40', '16:00', '16:20', '16:40', '17:00', '17:15', '17:30',
            '17:45', '18:00', '18:15', '18:30', '18:45', '19:00', '19:15', '19:30', '19:45',
            '20:00', '20:15', '20:30', '20:45', '21:00', '21:20',
          ],
          saturday: UNI_WEEKEND_MV_TO_UNI,
          sunday: UNI_WEEKEND_MV_TO_UNI,
        },
      },
      {
        id: 'uni-to-mv',
        label: {
          en: 'University → Monte Vista',
          zh: '大學站 → 翠擁華庭',
        },
        shortLabel: {
          en: 'From University',
          zh: '大學站開出',
        },
        subtitle: {
          en: 'Via Sunshine City (pick-up & drop-off)',
          zh: '經新港城（可上落客）',
        },
        boarding: {
          en: 'University Station',
          zh: '大學站',
        },
        estArrivals: [
          { stopEn: 'Sunshine City', stopZh: '新港城', offsetMin: 10 },
          { stopEn: 'Monte Vista', stopZh: '翠擁華庭', offsetMin: 16 },
        ],
        schedules: {
          weekday: [
            '07:10', '07:30', '07:45', '08:00', '08:15', '08:30', '08:45', '09:00', '09:15',
            '09:35', '09:55', '10:15', '10:35', '10:55', '11:15', '11:35', '11:55', '12:15',
            '12:35', '12:55', '13:15',
            '15:20', '15:40', '16:00', '16:20', '16:40', '17:00', '17:20', '17:35', '17:50',
            '18:05', '18:20', '18:35', '18:50', '19:05', '19:20', '19:35', '19:50', '20:05',
            '20:20', '20:35', '20:50', '21:05', '21:20', '21:40',
          ],
          saturday: UNI_WEEKEND_UNI_TO_MV,
          sunday: UNI_WEEKEND_UNI_TO_MV,
        },
      },
      {
        id: 'sc-to-mv',
        label: {
          en: 'Sunshine City → Monte Vista',
          zh: '新港城 → 翠擁華庭',
        },
        shortLabel: {
          en: 'From Sunshine City',
          zh: '新港城開出',
        },
        subtitle: {
          en: 'From University Station',
          zh: '由大學站開出',
        },
        boarding: {
          en: 'Sunshine City',
          zh: '新港城',
        },
        estArrivals: [
          { stopEn: 'Monte Vista', stopZh: '翠擁華庭', offsetMin: 6 },
        ],
        schedules: {
          weekday: [
            '07:20', '07:40', '07:55', '08:10', '08:25', '08:40', '08:55', '09:10', '09:25',
            '09:45', '10:05', '10:25', '10:45', '11:05', '11:25', '11:45', '12:05', '12:25',
            '12:45', '13:05', '13:25',
            '15:30', '15:50', '16:10', '16:30', '16:50', '17:10', '17:30', '17:45', '18:00',
            '18:15', '18:30', '18:45', '19:00', '19:15', '19:30', '19:45', '20:00', '20:15',
            '20:30', '20:45', '21:00', '21:15', '21:30', '21:50',
          ],
          saturday: UNI_WEEKEND_SC_TO_MV,
          sunday: UNI_WEEKEND_SC_TO_MV,
        },
      },
    ],
  },
  {
    id: 'diamond-hill',
    mergeWeekend: false,
    tabName: {
      en: 'Diamond Hill',
      zh: '鑽石山',
    },
    title: {
      en: 'Diamond Hill Line',
      zh: '鑽石山線',
    },
    accent: {
      light: '#3730a3',
      lightSoft: 'rgba(55, 48, 163, 0.10)',
      lightBorder: 'rgba(55, 48, 163, 0.25)',
      dark: '#818cf8',
      darkSoft: 'rgba(129, 140, 248, 0.16)',
      darkBorder: 'rgba(129, 140, 248, 0.32)',
    },
    travelInfo: {
      en: 'Direct shuttle between Monte Vista and Diamond Hill Station',
      zh: '直達專巴往返翠擁華庭及鑽石山站',
    },
    directions: [
      {
        id: 'mv-to-dh',
        label: {
          en: 'Monte Vista → Diamond Hill',
          zh: '翠擁華庭 → 鑽石山',
        },
        shortLabel: {
          en: 'To Diamond Hill',
          zh: '往鑽石山',
        },
        subtitle: {
          en: 'Departs from Monte Vista',
          zh: '翠擁華庭開',
        },
        boarding: {
          en: 'Monte Vista',
          zh: '翠擁華庭',
        },
        estArrivals: [],
        schedules: {
          weekday: [
            '07:00', '07:10', '07:20', '07:30', '07:40', '07:50', '08:00', '08:10', '08:20', '08:30',
            '09:00', '11:00',
            '16:00', '17:00', '18:00', '19:00', '20:00',
          ],
          saturday: [
            '07:20', '07:50', '08:30', '09:00', '10:00', '11:00',
            '16:00', '17:00', '18:00', '19:00', '20:00',
          ],
          sunday: [
            '07:00', '08:00', '09:00', '10:00', '11:00',
            '16:00', '17:00', '18:00', '19:00', '20:00',
          ],
        },
      },
      {
        id: 'dh-to-mv',
        label: {
          en: 'Diamond Hill → Monte Vista',
          zh: '鑽石山 → 翠擁華庭',
        },
        shortLabel: {
          en: 'From Diamond Hill',
          zh: '鑽石山開',
        },
        subtitle: {
          en: 'Departs from Diamond Hill Station',
          zh: '鑽石山站開',
        },
        boarding: {
          en: 'Diamond Hill Station',
          zh: '鑽石山站',
        },
        estArrivals: [],
        schedules: {
          weekday: [
            '09:20', '11:20',
            '16:20', '17:20', '18:00', '18:20', '18:40', '19:00', '19:20', '19:40', '20:00', '20:20',
          ],
          saturday: [
            '16:20', '17:20', '18:20', '19:20', '20:20',
          ],
          sunday: [
            '09:20', '10:20', '11:20',
            '16:20', '17:20', '18:20', '19:20', '20:20',
          ],
        },
      },
    ],
  },
];

export const NOTICES = {
  effectiveDate: '2023-12-01',
  phone: '2187 3255',
  phoneTel: '21873255',
  items: {
    en: [
      'All passengers are requested to present a valid Resident Smart Card when boarding.',
      'Schedules may be delayed or cancelled depending on road and traffic conditions.',
      'Two visitors may accompany each valid Resident Smart Card holder and must board last.',
      'University line: Monte Vista → University via Sunshine City is drop-off only at Sunshine City; University → Monte Vista allows pick-up & drop-off at Sunshine City (~10 min each leg from University/Sunshine City).',
      'Effective from 1 December 2023.',
    ],
    zh: [
      '乘客上車時必須展示有效住戶智能咭。',
      '因應路面交通情況，班次或會有所延誤或取消。',
      '每位持有有效住戶智能咭之住戶，可帶同兩位訪客乘車，但有關之訪客須在最後登車。',
      '新港城及大學線：翠擁華庭往大學站途經新港城只可落客；大學鐵路站往翠擁華庭途經新港城可以上／落客（往來大學站及新港城每程約需時10分鐘）。',
      '2023年12月1日起生效。',
    ],
  },
};

export const I18N = {
  en: {
    appTitle: 'Monte Vista Shuttle',
    appSubtitle: '翠擁華庭專巴時刻表',
    installApp: 'Install',
    langToggle: '繁體',
    dayTypes: {
      weekday: 'Mon–Fri',
      saturday: 'Saturday',
      sunday: 'Sun & Holiday',
      weekend: 'Sat, Sun & Holiday',
    },
    autoTag: 'Auto',
    manualTag: 'Manual',
    resetToday: 'Reset to Today',
    directionsHeading: 'Direction / Boarding Point',
    nextBus: 'Next Bus',
    departingSoon: 'Departing Soon',
    justDeparted: 'Previous bus just departed',
    departsAt: 'Departs',
    inCountdown: 'in',
    estArrival: 'Est. arrival',
    followingBuses: 'Following buses',
    noMoreFollowing: 'Last bus of the day',
    serviceEnded: 'Service ended for today',
    lastBusWas: 'Last departure was at',
    noServiceToday: 'No service on this day',
    monFriOnlyNote: 'This route operates Monday to Friday only (excluding Saturdays, Sundays & Public Holidays).',
    nextServiceLabel: 'Next service:',
    viewWeekdaySchedule: 'View Mon–Fri Schedule',
    tomorrow: 'Tomorrow',
    fullTimetable: 'Full Timetable',
    tripsCount: 'trips',
    morningSection: 'Morning (AM)',
    afternoonSection: 'Afternoon & Evening (PM)',
    nextPill: 'NEXT',
    endedLabel: 'Ended',
    noServiceLabel: 'No service',
    noticesSummary: 'Official Rules & 24h Control Room',
    controlRoomLabel: '24-hour Security Control Room:',
    weekdaysFull: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    weekdaysShort: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    tomorrowLabel: 'Tomorrow',
    todayLabel: 'Today',
    notifyBtn: 'Notify',
    notifiedBtn: 'Alert Set',
    reminderHint: 'Tap any upcoming time slot to be notified 5 min before departure',
    activeRemindersHeading: 'Active Alerts',
    cancelReminder: 'Cancel',
    reminderSetToast: 'Reminder set for {time} (alert at {notifyTime})',
    reminderSetClampedToast: 'Reminder set for {time} (will alert at departure)',
    reminderCancelledToast: 'Reminder cancelled for {time}',
    permissionDeniedNote:
      'Notifications are blocked in your browser settings. You will still see in-app alerts while this page is open.',
    permissionUnsupportedNote:
      'System notifications are not supported in this browser; in-app alerts will be shown while open.',
    notificationTitle: 'Bus Reminder',
    notificationBodyLead: '{direction} departs at {time} (in {lead} min)',
    notificationBodyNow: '{direction} departs at {time} (departing now)',
    alertAtPrefix: 'Alert',
  },
  zh: {
    appTitle: '翠擁華庭專巴',
    appSubtitle: 'Monte Vista Shuttle',
    installApp: '安裝 App',
    langToggle: 'EN',
    dayTypes: {
      weekday: '星期一至五',
      saturday: '星期六',
      sunday: '星期日及公眾假期',
      weekend: '星期六、日及公眾假期',
    },
    autoTag: '自動',
    manualTag: '手動',
    resetToday: '重設為今日',
    directionsHeading: '行車方向／上車點',
    nextBus: '下一班車',
    departingSoon: '即將開出',
    justDeparted: '上一班車剛開出',
    departsAt: '開出時間',
    inCountdown: '距離開出',
    estArrival: '預計到達',
    followingBuses: '隨後班次',
    noMoreFollowing: '今日尾班車',
    serviceEnded: '今日服務時間已過',
    lastBusWas: '今日尾班車為',
    noServiceToday: '本日暫停服務',
    monFriOnlyNote: '此路線僅於星期一至五服務（星期六、日及公眾假期暫停）。',
    nextServiceLabel: '下次服務：',
    viewWeekdaySchedule: '查看星期一至五時間表',
    tomorrow: '明日',
    fullTimetable: '完整時間表',
    tripsCount: '班',
    morningSection: '上午班次 (AM)',
    afternoonSection: '下午及晚間班次 (PM)',
    nextPill: '下班',
    endedLabel: '已尾班',
    noServiceLabel: '無服務',
    noticesSummary: '乘車守則及24小時保安控制室',
    controlRoomLabel: '24小時保安控制室查詢：',
    weekdaysFull: ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'],
    weekdaysShort: ['週日', '週一', '週二', '週三', '週四', '週五', '週六'],
    tomorrowLabel: '明日',
    todayLabel: '今日',
    notifyBtn: '到站提醒',
    notifiedBtn: '已設提醒',
    reminderHint: '點選未開出班次，將於開出前 5 分鐘通知提醒',
    activeRemindersHeading: '已設定提醒',
    cancelReminder: '取消',
    reminderSetToast: '已設定 {time} 提醒（將於 {notifyTime} 通知）',
    reminderSetClampedToast: '已設定 {time} 提醒（將於開出時通知）',
    reminderCancelledToast: '已取消 {time} 提醒',
    permissionDeniedNote: '瀏覽器已封鎖通知權限，請在設定開啟；保持此頁開啟仍會顯示畫面提示。',
    permissionUnsupportedNote: '此瀏覽器不支援系統通知；保持此頁開啟會顯示畫面提示。',
    notificationTitle: '專巴到站提醒',
    notificationBodyLead: '{direction} 將於 {time} 開出（尚餘 {lead} 分鐘）',
    notificationBodyNow: '{direction} 將於 {time} 開出（即將開出）',
    alertAtPrefix: '提醒',
  },
};
