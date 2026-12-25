'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createContext, runInContext } = require('node:vm');

// Use the host Date constructor so the resolvers accept local Date test inputs.
const window = {};
const context = createContext({ window, Date });
for (const file of ['calendar.js', 'calendar-1962.js']) {
  const filename = join(__dirname, '..', file);
  runInContext(readFileSync(filename, 'utf8'), context, { filename });
}
const calendars = {
  modern: window.RESOLVE_DAY_MODERN,
  '1962': window.RESOLVE_DAY_1962,
};

let checks = 0;
function checkDay(calendar, date, expected, input = date) {
  const day = calendars[calendar](input);
  for (const [field, value] of Object.entries({ date, ...expected })) {
    assert.equal(day[field], value, `${calendar} ${date}: ${field}`);
    checks++;
  }
}

// Dates checked against the USCCB calendars and GCatholic's 1962 Missal calendars.
// Modern: https://www.usccb.org/resources/liturgical-calendar-dioceses-united-states-america
// 1962: https://gcatholic.org/calendar/2024/Extraordinary-en
//       https://gcatholic.org/calendar/2025/Extraordinary-en
//       https://gcatholic.org/calendar/2026/Extraordinary-en
// Ascension and Epiphany differ by calendar and are checked separately below.
const sharedDays = [
  // Chant key, season, color, Sunday, dates in 2024, 2025, and 2026
  ['misereris',      'lent',   'violet', false, ['2024-02-14', '2025-03-05', '2026-02-18']], // Ash Wednesday
  ['laetare',        'lent',   'rose',   true,  ['2024-03-10', '2025-03-30', '2026-03-15']],
  ['resurrexi',      'easter', 'white',  true,  ['2024-03-31', '2025-04-20', '2026-04-05']], // Easter
  ['spiritus-domini', 'easter', 'red',   true,  ['2024-05-19', '2025-06-08', '2026-05-24']], // Pentecost
  ['ad-te-levavi',   'advent', 'violet', true,  ['2024-12-01', '2025-11-30', '2026-11-29']], // Advent I
  ['gaudete',        'advent', 'rose',   true,  ['2024-12-15', '2025-12-14', '2026-12-13']],
];
for (const [dayKey, season, color, isSunday, dates] of sharedDays) {
  for (const date of dates) {
    for (const calendar of Object.keys(calendars)) {
      checkDay(calendar, date, { dayKey, season, color, isSunday });
    }
  }
}

// Ascension: Thursday (Easter + 39) in 1962; the Seventh Sunday of Easter
// (Easter + 42) in the modern calendar, as in most dioceses of the United States.
for (const date of ['2024-05-09', '2025-05-29', '2026-05-14']) {
  checkDay('1962', date, { dayKey: 'viri-galilaei', season: 'easter', color: 'white', isSunday: false });
  assert.notEqual(calendars.modern(date).dayKey, 'viri-galilaei', `modern ${date} is not the Ascension`);
}
for (const date of ['2024-05-12', '2025-06-01', '2026-05-17']) {
  checkDay('modern', date, { dayKey: 'viri-galilaei', season: 'easter', color: 'white', isSunday: true });
}

// Epiphany: January 6 in 1962; the Sunday from January 2 to 8 in the modern calendar.
for (const date of ['2024-01-06', '2025-01-06', '2026-01-06']) {
  checkDay('1962', date, { dayKey: 'ecce-advenit', color: 'white' });
  assert.notEqual(calendars.modern(date).dayKey, 'ecce-advenit', `modern ${date} is not the Epiphany`);
}
for (const date of ['2024-01-07', '2025-01-05', '2026-01-04']) {
  checkDay('modern', date, { dayKey: 'ecce-advenit', season: 'christmas', color: 'white', isSunday: true });
}
// The Baptism of the Lord is the next Sunday, or the Monday after a January 7 Epiphany.
for (const date of ['2024-01-08', '2025-01-12', '2026-01-11']) {
  checkDay('modern', date, { dayKey: 'baptism-lord', color: 'white' });
}

// A, B, and C select different propers in the modern calendar.
for (const [date, cycle] of [['2024-03-10', 'B'], ['2025-03-30', 'C'], ['2026-03-15', 'A']]) {
  checkDay('modern', date, { cycle });
  checkDay('1962', date, { cycle: undefined });
}

// Compare the two results on the same civil date. The Sunday observance of
// Corpus Christi in the modern resolver follows the USCCB dates above.
const differentDays = [
  // Date, modern chant key, 1962 chant key
  ['2026-02-01', 'ot-4',       'septuagesima'],
  ['2026-02-08', 'ot-5',       'sexagesima'],
  ['2026-02-15', 'ot-6',       'quinquagesima'],
  ['2026-03-22', 'lent-5',     'passion'],
  ['2026-06-04', null,         'cibavit'], // 1962 Corpus Christi
  ['2026-06-07', 'cibavit',    'pent-2'],  // Modern Corpus Christi
  ['2026-10-25', 'ot-30',      'christ-king'],
  ['2026-11-22', 'christ-king', 'pent-23'], // Last Sunday after Pentecost in 1962
];
for (const [date, modernKey, missalKey] of differentDays) {
  checkDay('modern', date, { dayKey: modernKey });
  checkDay('1962', date, { dayKey: missalKey });
}

// Check Palm Sunday and the days of the Triduum without Mass before the Vigil.
// Good Friday and Holy Saturday lack day and Sunday keys to avoid borrowing chants.
for (const calendar of Object.keys(calendars)) {
  for (const date of ['2024-03-24', '2025-04-13', '2026-03-29']) {
    checkDay(calendar, date, { dayKey: 'palm', season: 'lent', isSunday: true });
  }
  for (const date of ['2026-04-03', '2026-04-04']) {
    checkDay(calendar, date, { dayKey: null, sundayKey: null, seasonKey: 'season-triduum-aliturgical' });
  }
}

// Fixed feasts that fall on a Sunday and take its place. Modern dates follow the
// USCCB calendars above; for 1962, GCatholic lists each feast as the day's Mass,
// with the Sunday only as a commemoration.
const sundayFeasts = [
  // Date, chant key, color
  ['2025-06-29', 'peter-paul',    'red'],
  ['2025-09-14', 'triumph-cross', 'red'],
  ['2026-11-01', 'all-saints',    'white'],
];
for (const [date, dayKey, color] of sundayFeasts) {
  for (const calendar of Object.keys(calendars)) {
    checkDay(calendar, date, { dayKey, color, isSunday: true });
  }
}
// Michaelmas is class I in 1962 and replaces the Sunday.
checkDay('1962', '2024-09-29', { dayKey: 'archangels', color: 'white', isSunday: true });
// All Souls replaces a Sunday in the modern calendar.
checkDay('modern', '2025-11-02', { dayKey: 'requiem', color: 'violet' });

// The modern calendar uses red on Palm Sunday and keeps Mary, Mother of the Church
// on Pentecost Monday (2018 decree), ahead of the optional memorials that day.
for (const date of ['2024-03-24', '2025-04-13', '2026-03-29']) {
  checkDay('modern', date, { dayKey: 'palm', color: 'red' });
}
for (const date of ['2024-05-20', '2025-06-09', '2026-05-25']) {
  checkDay('modern', date, { dayKey: 'mary-mother-of-the-church', color: 'white' });
}

// 1962 (GCatholic): a class I or class II feast of the Lord takes a Sunday of class II,
// and the Immaculate Conception also takes the Advent Sunday it meets.
checkDay('1962', '2025-02-02', { dayKey: 'candlemas', color: 'white', isSunday: true });
checkDay('1962', '2024-12-08', { dayKey: 'immaculate-conception', color: 'white', isSunday: true });

// 1962 transfers (GCatholic): the Annunciation leaves Holy Week for the Monday after
// Low Sunday, and All Souls leaves a Sunday for the Monday.
checkDay('1962', '2024-03-25', { dayKey: null, sundayKey: 'palm', color: 'violet' });
checkDay('1962', '2024-04-08', { dayKey: 'annunciation', color: 'white' });
checkDay('1962', '2025-11-02', { dayKey: 'pent-21', color: 'green', isSunday: true });
checkDay('1962', '2025-11-03', { dayKey: 'requiem', color: 'violet' });

// 1962 Pentecost (GCatholic): the Vigil and the octave days are red class I days that
// no saint's feast displaces, and they keep the Pentecost season.
checkDay('1962', '2026-05-23', { dayKey: null, season: 'easter', color: 'red' });
for (const date of ['2025-06-09', '2025-06-10', '2026-05-25', '2026-05-26', '2026-05-30']) {
  checkDay('1962', date, { dayKey: null, sundayKey: 'spiritus-domini', season: 'easter', color: 'red' });
}

// 1962 weekdays that repeat the Ascension's Mass or the Epiphany's (1962 Missal,
// pp. 35-38 and 332; Acta Apostolicae Sedis 52, 1960, pp. 617, 710 and 712-713).
checkDay('1962', '2026-05-15', { title: 'Friday after the Ascension', sundayKey: 'viri-galilaei' });
checkDay('1962', '2026-05-21', { title: 'Thursday after the Sunday after the Ascension', sundayKey: 'viri-galilaei' });
checkDay('1962', '2027-01-07', { title: 'Thursday after Epiphany', sundayKey: 'ecce-advenit', color: 'white' });
checkDay('1962', '2027-01-11', { title: 'Monday of the First Week after Epiphany', sundayKey: 'epiph-1', color: 'white' });
checkDay('1962', '2027-01-13', { dayKey: 'ecce-advenit', color: 'white' });
checkDay('1962', '2027-01-15', { sundayKey: 'epiph-1', color: 'green' });
checkDay('1962', '2027-01-18', { sundayKey: 'epiph-2', color: 'green' });
// The 1960 reform dropped St. Anacletus (Acta, p. 707).
checkDay('1962', '2027-07-13', { rank: 'Feria' });

// Martyrs are red, and rose belongs to Gaudete and Laetare Sundays alone.
for (const calendar of Object.keys(calendars)) {
  for (let t = Date.UTC(2024, 0, 1); t < Date.UTC(2035, 0, 1); t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    const day = calendars[calendar](date);
    if (/Martyr/.test(day.title)) checkDay(calendar, date, { color: 'red' });
    if (day.color === 'rose') checkDay(calendar, date, { isSunday: true });
  }
}

// Modern: only Solemnities and Feasts of the Lord replace an Ordinary Time Sunday
// (Universal Norms on the Liturgical Year and the Calendar, no. 5).
checkDay('modern', '2027-07-25', { dayKey: 'ot-17', color: 'green' }); // St. James
checkDay('modern', '2029-11-18', { dayKey: 'ot-33', color: 'green' }); // Dedication of the Basilicas
checkDay('modern', '2026-06-28', { dayKey: 'ot-13', color: 'green' }); // vigil of Sts. Peter and Paul
checkDay('modern', '2025-11-09', { dayKey: 'dedication-lateran', color: 'white' });
checkDay('modern', '2028-07-25', { dayKey: 'common-apostles', color: 'red' }); // St. James on a Tuesday

for (const calendar of Object.keys(calendars)) {
  checkDay(calendar, '2026-04-05', { dayKey: 'resurrexi' }, new Date(2026, 3, 5, 0, 15));
  checkDay(calendar, '2025-11-30', { dayKey: 'ad-te-levavi' }, new Date(2025, 10, 30, 23, 45));
}

console.log(`${checks} calendar model checks passed.`);
