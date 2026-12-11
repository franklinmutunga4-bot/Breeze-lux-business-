/**
 * Breeze Lux backend (Google Apps Script + Google Sheets). Free, no server needed.
 *
 * SET UP (about 10 minutes):
 * 1. Go to sheets.google.com and create a blank sheet named "Breeze Lux Data".
 * 2. In that sheet: Extensions > Apps Script. Delete what is there and paste this whole file.
 * 3. Tap Save, then Deploy > New deployment > type: Web app.
 *      Execute as: Me
 *      Who has access: Anyone
 *    Tap Deploy and allow the permissions (Sheets and Gmail sending).
 * 4. Copy the Web app URL and paste it into config.js on your site.
 * 5. If you change this code later: Deploy > Manage deployments > edit > New version > Deploy.
 *
 * WHAT IT DOES
 * - Feedback form: saves each message in the "Feedback" tab AND emails it to OWNER_EMAIL.
 * - Reviews page: shows only rows where you typed "yes" in the "Approved" column, the customer
 *   ticked "may publish", and the type is not a Complaint. Names show as first name + initial.
 * - Accounts: signup and login. Passwords are stored salted and hashed, never as plain text.
 * - Forgot password: a customer gets a 6-digit code by email (valid 15 minutes) and sets a new password
 *   themselves. This is why an email address is required when creating an account.
 */

var OWNER_EMAIL = 'franklinmutunga4@gmail.com';
var SESSION_DAYS = 30;
var TYPES = ['Feedback', 'Complaint', 'Compliment', 'Suggestion'];

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'reviews';
  if (action === 'reviews') return json_({ ok: true, reviews: getReviews_() });
  return json_({ ok: false, error: 'Unknown action' });
}

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    switch (d.action) {
      case 'feedback': return json_(saveFeedback_(d));
      case 'signup': return json_(signup_(d));
      case 'login': return json_(login_(d));
      case 'forgot': return json_(forgot_(d));
      case 'reset': return json_(reset_(d));
      case 'me': return json_(me_(d));
      case 'logout': return json_(logout_(d));
    }
    return json_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return json_({ ok: false, error: 'Something went wrong. Please try again.' });
  }
}

/* ---------- Helpers ---------- */

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function sheet_(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.setFrozenRows(1);
  }
  return sh;
}

function feedbackSheet_() {
  return sheet_('Feedback', ['Date', 'Name', 'Phone', 'Email', 'Type', 'Rating', 'Area', 'Message', 'May publish', 'Approved']);
}
function usersSheet_() {
  return sheet_('Users', ['Created', 'Name', 'Phone', 'Email', 'Salt', 'Hash']);
}
function sessionsSheet_() {
  return sheet_('Sessions', ['TokenHash', 'Phone', 'Expires']);
}

function clean_(s, max) {
  return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
}

// Stops a cell starting with = + - @ from being run as a spreadsheet formula
function safe_(s) {
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function normPhone_(p) {
  p = String(p || '').replace(/[^\d+]/g, '');
  if (p.charAt(0) === '+') p = p.slice(1);
  if (/^0\d{9}$/.test(p)) p = '254' + p.slice(1);
  else if (/^[17]\d{8}$/.test(p)) p = '254' + p;
  return p;
}

function validEmail_(e) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
}

function toHex_(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
}

function sha_(text) {
  return toHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text));
}

function hash_(password, salt) {
  var h = salt + password;
  for (var i = 0; i < 1000; i++) h = sha_(h + salt);
  return h;
}

function displayName_(name) {
  var parts = String(name).trim().split(/\s+/);
  var first = parts[0] || 'Customer';
  return parts.length > 1 ? first + ' ' + parts[parts.length - 1].charAt(0).toUpperCase() + '.' : first;
}

/* ---------- Feedback and reviews ---------- */

function saveFeedback_(d) {
  if (d.website) return { ok: true }; // hidden spam trap: bots fill it in, people do not

  var name = clean_(d.name, 60);
  var phone = normPhone_(d.phone);
  var email = clean_(d.email, 100);
  var type = TYPES.indexOf(d.type) > -1 ? d.type : 'Feedback';
  var rating = Math.max(0, Math.min(5, parseInt(d.rating, 10) || 0));
  var area = clean_(d.area, 60);
  var message = clean_(d.message, 2000);
  var mayPublish = d.canPublish === true ? 'yes' : 'no';

  if (!name || !message) return { ok: false, error: 'Please fill in your name and message.' };
  if (!/^254\d{9}$/.test(phone)) return { ok: false, error: 'Please enter a valid phone number.' };
  if (email && !validEmail_(email)) email = '';

  var cache = CacheService.getScriptCache();
  var key = 'fb_' + phone;
  var count = Number(cache.get(key) || 0);
  if (count >= 5) return { ok: false, error: 'You have sent several messages recently. Please try again later.' };
  cache.put(key, String(count + 1), 3600);

  feedbackSheet_().appendRow([
    new Date(), safe_(name), phone, safe_(email), type, rating || '', safe_(area), safe_(message), mayPublish, ''
  ]);

  try {
    var mail = {
      to: OWNER_EMAIL,
      subject: '[Breeze Lux] ' + type + ' from ' + name,
      body:
        'New ' + type + ' on the Breeze Lux website\n\n' +
        'Name: ' + name + '\n' +
        'Phone: ' + phone + '\n' +
        'Email: ' + (email || 'not given') + '\n' +
        'Area: ' + (area || 'not given') + '\n' +
        'Rating: ' + (rating ? rating + ' / 5' : 'not given') + '\n' +
        'May be shown on Reviews page: ' + mayPublish + '\n\n' +
        message + '\n\n' +
        'To publish it on the Reviews page, open the "Feedback" tab and type yes in the Approved column.'
    };
    if (email) mail.replyTo = email;
    MailApp.sendEmail(mail);
  } catch (err) {
    // The message is already saved in the sheet even if the email fails
  }

  return { ok: true };
}

function getReviews_() {
  var rows = feedbackSheet_().getDataRange().getValues();
  var out = [];
  for (var i = rows.length - 1; i >= 1; i--) {
    var r = rows[i];
    var approved = String(r[9]).toLowerCase() === 'yes';
    var allowed = String(r[8]).toLowerCase() === 'yes';
    if (approved && allowed && r[4] !== 'Complaint') {
      out.push({
        name: displayName_(r[1]),
        area: String(r[6] || ''),
        rating: Number(r[5]) || 0,
        message: String(r[7]),
        date: r[0] instanceof Date ? r[0].toISOString() : ''
      });
    }
    if (out.length >= 30) break;
  }
  return out;
}

/* ---------- Accounts ---------- */

function findUser_(phone, email) {
  var rows = usersSheet_().getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var samePhone = phone && String(rows[i][2]) === phone;
    var sameEmail = email && String(rows[i][3]).toLowerCase() === email;
    if (samePhone || sameEmail) return { row: rows[i], index: i + 1 };
  }
  return null;
}

function publicUser_(row) {
  return { name: String(row[1]), phone: String(row[2]), email: String(row[3] || '') };
}

function createSession_(phone) {
  var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  sessionsSheet_().appendRow([sha_(token), phone, Date.now() + SESSION_DAYS * 86400000]);
  return token;
}

function findSession_(token) {
  if (!token) return null;
  var th = sha_(String(token));
  var sh = sessionsSheet_();
  var rows = sh.getDataRange().getValues();
  for (var i = rows.length - 1; i >= 1; i--) {
    if (rows[i][0] === th) {
      if (Number(rows[i][2]) < Date.now()) return null;
      return { phone: String(rows[i][1]), index: i + 1, sheet: sh };
    }
  }
  return null;
}

function signup_(d) {
  var name = clean_(d.name, 60);
  var phone = normPhone_(d.phone);
  var email = clean_(d.email, 100).toLowerCase();
  var password = String(d.password || '');

  if (name.length < 2) return { ok: false, error: 'Please enter your name.' };
  if (!/^254\d{9}$/.test(phone)) return { ok: false, error: 'Please enter a valid Kenyan phone number.' };
  if (!email || !validEmail_(email)) return { ok: false, error: 'Please enter a valid email address. We use it to help you get back into your account.' };
  if (password.length < 8 || password.length > 100) return { ok: false, error: 'Your password needs at least 8 characters.' };

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (findUser_(phone, email)) {
      return { ok: false, error: 'An account with this phone number or email already exists. Try logging in.' };
    }
    var salt = Utilities.getUuid();
    usersSheet_().appendRow([new Date(), safe_(name), phone, safe_(email), salt, hash_(password, salt)]);
  } finally {
    lock.releaseLock();
  }

  return { ok: true, token: createSession_(phone), user: { name: name, phone: phone, email: email } };
}

function login_(d) {
  var id = clean_(d.id, 100).toLowerCase();
  var password = String(d.password || '');
  if (!id || !password) return { ok: false, error: 'Please fill in both fields.' };

  var isEmail = id.indexOf('@') > -1;
  var phone = isEmail ? '' : normPhone_(id);

  var cache = CacheService.getScriptCache();
  var key = 'try_' + (isEmail ? id : phone);
  var tries = Number(cache.get(key) || 0);
  if (tries >= 8) return { ok: false, error: 'Too many attempts. Please try again in 15 minutes.' };

  var found = findUser_(phone, isEmail ? id : '');
  var good = found && hash_(password, String(found.row[4])) === String(found.row[5]);
  if (!good) {
    cache.put(key, String(tries + 1), 900);
    return { ok: false, error: 'Wrong phone number, email or password.' };
  }

  cache.remove(key);
  return { ok: true, token: createSession_(String(found.row[2])), user: publicUser_(found.row) };
}

function me_(d) {
  var s = findSession_(d.token);
  if (!s) return { ok: false, code: 'auth', error: 'Please log in again.' };
  var found = findUser_(s.phone, '');
  if (!found) return { ok: false, code: 'auth', error: 'Please log in again.' };
  return { ok: true, user: publicUser_(found.row) };
}

function logout_(d) {
  var s = findSession_(d.token);
  if (s) s.sheet.deleteRow(s.index);
  return { ok: true };
}

/* ---------- Forgot password (self-service recovery by email code) ---------- */

function forgot_(d) {
  var email = clean_(d.email, 100).toLowerCase();
  if (!validEmail_(email)) return { ok: false, error: 'Please enter a valid email address.' };

  var cache = CacheService.getScriptCache();
  var limitKey = 'fg_' + email;
  var asked = Number(cache.get(limitKey) || 0);
  if (asked >= 3) return { ok: false, error: 'Too many requests. Please try again in an hour.' };
  cache.put(limitKey, String(asked + 1), 3600);

  var found = findUser_('', email);
  if (found) {
    var code = String(parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 8), 16) % 900000 + 100000);
    cache.put('rs_' + email, JSON.stringify({ h: sha_(code + ':' + email), tries: 0 }), 900);
    try {
      MailApp.sendEmail({
        to: email,
        subject: 'Your Breeze Lux password reset code',
        body:
          'Hello ' + String(found.row[1]).split(' ')[0] + ',\n\n' +
          'Your Breeze Lux password reset code is: ' + code + '\n\n' +
          'It works for 15 minutes. If you did not ask for this, you can ignore this email and your password stays the same.\n\n' +
          'Breeze Lux, Nakuru'
      });
    } catch (err) {}
  }
  // Same answer whether or not the email has an account, so nobody can use this to find out who is a customer
  return { ok: true };
}

function reset_(d) {
  var email = clean_(d.email, 100).toLowerCase();
  var code = String(d.code || '').replace(/\s/g, '');
  var password = String(d.password || '');
  if (!validEmail_(email) || !code) return { ok: false, error: 'Please enter the code from your email.' };
  if (password.length < 8 || password.length > 100) return { ok: false, error: 'Your new password needs at least 8 characters.' };

  var cache = CacheService.getScriptCache();
  var raw = cache.get('rs_' + email);
  if (!raw) return { ok: false, error: 'That code has expired. Please ask for a new one.' };
  var entry = JSON.parse(raw);
  if (entry.tries >= 5) {
    cache.remove('rs_' + email);
    return { ok: false, error: 'Too many wrong tries. Please ask for a new code.' };
  }
  if (sha_(code + ':' + email) !== entry.h) {
    entry.tries++;
    cache.put('rs_' + email, JSON.stringify(entry), 900);
    return { ok: false, error: 'That code is not correct.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  var user;
  try {
    var found = findUser_('', email);
    if (!found) return { ok: false, error: 'Something went wrong. Please try again.' };
    var salt = Utilities.getUuid();
    usersSheet_().getRange(found.index, 5, 1, 2).setValues([[salt, hash_(password, salt)]]);
    user = found.row;

    // Sign out every device that was logged in with the old password
    var sh = sessionsSheet_();
    var rows = sh.getDataRange().getValues();
    for (var i = rows.length - 1; i >= 1; i--) {
      if (String(rows[i][1]) === String(found.row[2])) sh.deleteRow(i + 1);
    }
  } finally {
    lock.releaseLock();
  }

  cache.remove('rs_' + email);
  return { ok: true, token: createSession_(String(user[2])), user: publicUser_(user) };
}
