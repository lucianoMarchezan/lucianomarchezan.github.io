/**
 * Meeting booking backend for lucianomarchezan.github.io
 *
 * Deploy as a Web app:  Execute as = Me,  Who has access = Anyone.
 * See README.md in this folder for the full setup.
 *
 * Flow:
 *   1. Visitor picks a slot on /book/  -> this script creates a PENDING hold on your
 *      calendar (no guest added, so the visitor receives nothing yet) and emails YOU.
 *   2. You open the link in that email and press Confirm or Decline.
 *   3. Confirm -> the visitor is added as a guest via the Calendar API, which emails them the invite.
 *      Decline -> the hold is deleted and the visitor gets a short automated note.
 */

// ====================== CONFIG (edit these) ======================
var CONFIG = {
  OWNER_NAME: 'Luciano Marchezan de Paula',
  TIMEZONE: 'Europe/London',

  // Bookable window, local to TIMEZONE. Days: 1=Mon ... 7=Sun
  DAYS: [1, 2, 3, 4, 5],
  START_HOUR: 9,
  END_HOUR: 17,

  SLOT_MINUTES: 30,
  BUFFER_MINUTES: 0,          // free gap required before and after each meeting
  MIN_NOTICE_HOURS: 24,       // earliest bookable time from now
  MAX_DAYS_AHEAD: 28,         // how far ahead people can book

  // Calendars checked for conflicts. 'primary' = your main calendar.
  // Add others (e.g. a subscribed university calendar) by their calendar ID / email.
  CALENDAR_IDS: ['primary'],
  BLOCK_ON_ALL_DAY_EVENTS: true,   // treat all-day events (holiday, OOO...) as busy

  // Meeting details put in the invite
  ZOOM_LINK: 'https://york-ac-uk.zoom.us/j/94220595801?pwd=tbQqIZsKVCAWPFtZNDgMJ8LFdjaqrw.1',
  IN_PERSON_LOCATION: 'University of York, CSE/032',

  // Abuse limits
  MAX_REQUESTS_PER_EMAIL_PER_DAY: 3
};
// ================================================================

var HOLD_PREFIX = '[Pending] ';

/* ---------- Web app entry point (all requests are GET) ---------- */
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    switch (p.action) {
      case 'slots':  return json_({ ok: true, slots: getSlots_(), slotMinutes: CONFIG.SLOT_MINUTES, tz: CONFIG.TIMEZONE });
      case 'book':   return json_(book_(p));
      case 'review': return reviewPage_(p);
      default:       return json_({ ok: false, error: 'Unknown action' });
    }
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'Something went wrong. Please try again.' });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- Availability ---------- */
function calendars_() {
  return CONFIG.CALENDAR_IDS.map(function (id) {
    return id === 'primary' ? CalendarApp.getDefaultCalendar() : CalendarApp.getCalendarById(id);
  }).filter(Boolean);
}

function getSlots_() {
  var now = new Date();
  var earliest = new Date(now.getTime() + CONFIG.MIN_NOTICE_HOURS * 3600 * 1000);
  var horizon = new Date(now.getTime() + (CONFIG.MAX_DAYS_AHEAD + 1) * 86400 * 1000);
  var buf = CONFIG.BUFFER_MINUTES * 60000;

  // Fetch busy intervals once for the whole horizon
  var busy = [];
  calendars_().forEach(function (cal) {
    cal.getEvents(now, horizon).forEach(function (ev) {
      if (ev.getMyStatus() === CalendarApp.GuestStatus.NO) return;            // declined
      if (ev.isAllDayEvent() && !CONFIG.BLOCK_ON_ALL_DAY_EVENTS) return;
      busy.push([ev.getStartTime().getTime() - buf, ev.getEndTime().getTime() + buf]);
    });
  });

  var slots = [];
  var seenDays = {};
  for (var d = 0; d <= CONFIG.MAX_DAYS_AHEAD + 1; d++) {
    var base = new Date(now.getTime() + d * 86400 * 1000);
    var ymd = Utilities.formatDate(base, CONFIG.TIMEZONE, 'yyyy-MM-dd');
    if (seenDays[ymd]) continue;
    seenDays[ymd] = true;
    var dow = Number(Utilities.formatDate(base, CONFIG.TIMEZONE, 'u'));
    if (CONFIG.DAYS.indexOf(dow) === -1) continue;

    var minutes = CONFIG.START_HOUR * 60;
    var endMin = CONFIG.END_HOUR * 60;
    for (; minutes + CONFIG.SLOT_MINUTES <= endMin; minutes += CONFIG.SLOT_MINUTES) {
      var hh = ('0' + Math.floor(minutes / 60)).slice(-2);
      var mm = ('0' + (minutes % 60)).slice(-2);
      var start = Utilities.parseDate(ymd + ' ' + hh + ':' + mm, CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm');
      var s = start.getTime();
      var en = s + CONFIG.SLOT_MINUTES * 60000;
      if (s < earliest.getTime() || s > horizon.getTime()) continue;
      var clash = busy.some(function (b) { return s < b[1] && en > b[0]; });
      if (!clash) slots.push(start.toISOString());
    }
  }
  return slots;
}

/* ---------- Booking request ---------- */
function book_(p) {
  // Honeypot: real visitors never fill this hidden field
  if (p.website) return { ok: true };

  var name = String(p.name || '').trim().slice(0, 100);
  var email = String(p.email || '').trim().toLowerCase().slice(0, 200);
  var mode = p.mode === 'in-person' ? 'in-person' : 'online';
  var message = String(p.message || '').trim().slice(0, 1000);
  var slot = String(p.slot || '');

  if (!name) return { ok: false, error: 'Please enter your name.' };
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) return { ok: false, error: 'Please enter a valid email address.' };
  var start = new Date(slot);
  if (isNaN(start.getTime())) return { ok: false, error: 'Invalid time slot.' };

  // Rate limit per email
  var cache = CacheService.getScriptCache();
  var key = 'rl_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, email));
  var count = Number(cache.get(key) || 0);
  if (count >= CONFIG.MAX_REQUESTS_PER_EMAIL_PER_DAY) return { ok: false, error: 'Too many requests from this email today. Please try again tomorrow.' };

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    // Re-check that the slot is still genuinely free (also blocks made-up times)
    if (getSlots_().indexOf(start.toISOString()) === -1) {
      return { ok: false, error: 'Sorry, that time was just taken. Please pick another.', stale: true };
    }
    var end = new Date(start.getTime() + CONFIG.SLOT_MINUTES * 60000);
    var cal = CalendarApp.getDefaultCalendar();
    var ev = cal.createEvent(HOLD_PREFIX + 'Meeting with ' + name, start, end, {
      description: 'Requested via website\n\nName: ' + name + '\nEmail: ' + email +
                   '\nFormat: ' + (mode === 'online' ? 'Online (Zoom)' : 'In person') +
                   '\n\nMessage:\n' + (message || '(none)')
    });
    ev.setTag('status', 'pending');
    ev.setTag('name', name);
    ev.setTag('email', email);
    ev.setTag('mode', mode);
    ev.setColor(CalendarApp.EventColor.GRAY);
    cache.put(key, String(count + 1), 86400);
  } finally {
    lock.releaseLock();
  }

  var id = ev.getId();
  var link = ScriptApp.getService().getUrl() + '?action=review&id=' + encodeURIComponent(id) + '&sig=' + sign_(id);
  var when = fmt_(start);

  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(),
    subject: 'Meeting request from ' + name + ' – ' + when,
    htmlBody: '<p><b>' + esc_(name) + '</b> (' + esc_(email) + ') asked to meet.</p>' +
      '<p><b>When:</b> ' + esc_(when) + ' (' + CONFIG.TIMEZONE + ')<br><b>Format:</b> ' +
      (mode === 'online' ? 'Online (Zoom)' : 'In person') + '</p>' +
      '<p><b>Message:</b><br>' + esc_(message || '(none)').replace(/\n/g, '<br>') + '</p>' +
      '<p><a href="' + link + '">Review: confirm or decline</a></p>' +
      '<p style="color:#666">The slot is held on your calendar as "' + HOLD_PREFIX + 'Meeting with …". ' +
      'The visitor receives a calendar invite only after you confirm.</p>'
  });

  MailApp.sendEmail({
    to: email,
    name: 'Booking assistant (automated)',
    replyTo: Session.getEffectiveUser().getEmail(),
    subject: 'Meeting request received – ' + CONFIG.OWNER_NAME,
    body: 'Hi ' + name + ',\n\nThis is an automated message. Your request to meet with ' + CONFIG.OWNER_NAME +
          ' on ' + when + ' (' + CONFIG.TIMEZONE + ') has been received and is awaiting confirmation. ' +
          'If it is confirmed you will receive a Google Calendar invite.\n\nYou can reply to this email if you need to change anything.'
  });

  return { ok: true };
}

/* ---------- Owner review page (buttons, so email link-scanners can't trigger actions) ---------- */
function reviewPage_(p) {
  if (!p.id || p.sig !== sign_(p.id)) return html_('<p>Invalid or expired link.</p>');
  var ev = CalendarApp.getDefaultCalendar().getEventById(p.id);
  if (!ev) return html_('<p>This request no longer exists (already declined or deleted).</p>');
  var status = ev.getTag('status');
  if (status === 'confirmed') return html_('<p>Already confirmed. ✓</p>');

  var t = HtmlService.createTemplate(
    '<div style="font-family:sans-serif;max-width:480px;margin:40px auto">' +
    '<h3>Meeting request</h3>' +
    '<p><b><?= name ?></b> &lt;<?= email ?>&gt;<br><?= when ?> (<?= tz ?>)<br><?= mode ?></p>' +
    '<p id="msg"></p>' +
    '<button id="ok" style="padding:8px 16px">Confirm &amp; send invite</button> ' +
    '<button id="no" style="padding:8px 16px">Decline</button>' +
    '<script>' +
    'function go(d){document.getElementById("ok").disabled=document.getElementById("no").disabled=true;' +
    'google.script.run.withSuccessHandler(function(m){document.getElementById("msg").textContent=m})' +
    '.withFailureHandler(function(e){document.getElementById("msg").textContent="Error: "+e.message})' +
    '.decide(<?!= JSON.stringify(id) ?>,<?!= JSON.stringify(sig) ?>,d)}' +
    'document.getElementById("ok").onclick=function(){go("confirm")};' +
    'document.getElementById("no").onclick=function(){go("decline")};' +
    '</script></div>');
  t.name = ev.getTag('name'); t.email = ev.getTag('email'); t.tz = CONFIG.TIMEZONE;
  t.when = fmt_(ev.getStartTime());
  t.mode = ev.getTag('mode') === 'online' ? 'Online (Zoom)' : 'In person';
  t.id = p.id; t.sig = p.sig;
  return t.evaluate().setTitle('Meeting request');
}

// Called from the review page via google.script.run
function decide(id, sig, decision) {
  if (sig !== sign_(id)) throw new Error('Invalid link');
  var ev = CalendarApp.getDefaultCalendar().getEventById(id);
  if (!ev) throw new Error('Request no longer exists');
  var email = ev.getTag('email'), name = ev.getTag('name'), mode = ev.getTag('mode');
  var when = fmt_(ev.getStartTime());
  if (ev.getTag('status') === 'confirmed') return 'Already confirmed.';

  if (decision === 'confirm') {
    ev.setTitle(CONFIG.OWNER_NAME + ' / ' + name);
    ev.setLocation(mode === 'online' ? CONFIG.ZOOM_LINK : CONFIG.IN_PERSON_LOCATION);
    ev.setDescription((mode === 'online' ? 'Online meeting. Zoom: ' + CONFIG.ZOOM_LINK : 'In-person meeting at: ' + CONFIG.IN_PERSON_LOCATION));
    ev.setColor(CalendarApp.EventColor.PALE_BLUE);
    ev.setTag('status', 'confirmed');
    // Add the guest through the Calendar API so Google also EMAILS the invite
    // (CalendarApp.addGuest alone can add it silently). Needs the Calendar advanced service.
    Calendar.Events.patch(
      { attendees: [{ email: email, displayName: name }] },
      'primary',
      id.replace(/@google\.com$/, ''),
      { sendUpdates: 'all' }
    );
    return 'Confirmed. An invite was sent to ' + email + '.';
  }
  ev.deleteEvent();
  MailApp.sendEmail({
    to: email,
    name: 'Booking assistant (automated)',
    replyTo: Session.getEffectiveUser().getEmail(),
    subject: 'About your meeting request – ' + CONFIG.OWNER_NAME,
    body: 'Hi ' + name + ',\n\nThis is an automated message. Unfortunately the requested time (' + when +
          ') could not be accommodated. You are welcome to pick another slot on the booking page, or reply to this email.'
  });
  return 'Declined. The slot is free again and ' + email + ' was notified.';
}

/* ---------- Helpers ---------- */
function sign_(s) {
  var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret) { secret = Utilities.getUuid() + Utilities.getUuid(); PropertiesService.getScriptProperties().setProperty('SECRET', secret); }
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, secret));
}
function fmt_(d) { return Utilities.formatDate(d, CONFIG.TIMEZONE, 'EEE d MMM yyyy, HH:mm'); }
function esc_(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function html_(body) { return HtmlService.createHtmlOutput('<div style="font-family:sans-serif;max-width:480px;margin:40px auto">' + body + '</div>'); }

/** Run once from the editor to grant calendar + mail permissions. */
function authorize() {
  CalendarApp.getDefaultCalendar().getName();
  MailApp.getRemainingDailyQuota();
  Calendar.CalendarList.list({ maxResults: 1 });   // needs the Calendar advanced service (see README)
}
