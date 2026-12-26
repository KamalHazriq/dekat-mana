/**
 * Dekat: the link between the app and your Google Sheet.
 *
 * `connect/connect.mjs` puts this into the sheet and publishes it. README.md has
 * the steps, and how to do the same by hand.
 *
 * It opens ONE tab of this sheet and nothing else, although Google's approval
 * screen has no way to say so and asks for all your spreadsheets. Every request
 * must carry the secret key that `setup` makes. The key is stored here, never in
 * the app's code.
 */

var TAB = 'places (1)';

/** The only columns the app may change. */
var EDITABLE = ['visited', 'visited_at', 'lat', 'lng', 'address', 'geo_confidence',
  'google_name', 'place_id', 'google_rating', 'google_reviews', 'primary_type', 'area', 'city',
  'notes', 'source_link'];

var MAX_TEXT = 1000;

// ---------------------------------------------------------------- set up

/** Makes the key and remembers which sheet this is. Safe to run again. */
function setup() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('KEY')) props.setProperty('KEY', newKey_());
  // A web app has no "current" spreadsheet, so this one is remembered here.
  props.setProperty('SHEET', SpreadsheetApp.getActiveSpreadsheet().getId());
  var count = readAll_().length - 1;
  console.log('Ready. The tab "' + TAB + '" has ' + count + ' rows.');
}

/** Adds a "Dekat" menu to the sheet. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Dekat')
    .addItem('Connect a phone', 'connectPhone')
    .addItem('Disconnect every phone', 'resetKey')
    .addToUi();
}

/** The app's address. The connect code goes after a #, which browsers never send to any server. */
var APP = 'https://kamalhazriq.github.io/dekat-mana/';

function connectPhone() {
  setup();
  var ui = SpreadsheetApp.getUi();
  var props = PropertiesService.getScriptProperties();
  // connect.mjs writes WEB_APP. Set up by hand, the address is asked for once.
  var url = (typeof WEB_APP === 'string' && WEB_APP) || props.getProperty('URL');
  if (!url) {
    var asked = ui.prompt('Web app address', 'Paste the Web app URL from Deploy > Manage deployments. It ends with /exec.', ui.ButtonSet.OK_CANCEL);
    if (asked.getSelectedButton() !== ui.Button.OK) return;
    url = asked.getResponseText().trim();
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) {
      ui.alert('That is not the address', 'It should start with https://script.google.com and end with /exec.', ui.ButtonSet.OK);
      return;
    }
    props.setProperty('URL', url);
  }
  var code = 'dekat:' + Utilities.base64EncodeWebSafe(JSON.stringify({ u: url, k: props.getProperty('KEY') })).replace(/=+$/, '');
  var html = '<style>body{font:15px/1.5 Arial,sans-serif;color:#10211b;margin:4px 8px}a{display:block;margin:14px 0;padding:13px;border-radius:12px;' +
    'background:#0b6b4f;color:#fff;text-align:center;text-decoration:none;font-weight:bold}textarea{width:100%;box-sizing:border-box;height:88px;font:12px monospace}</style>' +
    '<p>Open Dekat on this computer. It connects itself, then shows a code to scan with your phone.</p>' +
    '<a href="' + APP + '#connect=' + code + '" target="_blank" rel="noopener">Open Dekat and connect</a>' +
    '<p>Or copy this and paste it into the app’s settings. Treat it like a password: it can read and change your list.</p>' +
    '<textarea readonly onclick="this.select()">' + code + '</textarea>';
  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(440).setHeight(330), 'Connect a phone');
}

function resetKey() {
  PropertiesService.getScriptProperties().setProperty('KEY', newKey_());
  connectPhone();
}

function newKey_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

// ---------------------------------------------------------------- requests

function doGet() {
  return reply_({ ok: true, data: 'Dekat is running. Open the app to use it.' });
}

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var key = PropertiesService.getScriptProperties().getProperty('KEY');
    if (!key || typeof req.key !== 'string' || !same_(req.key, key)) {
      return reply_({ ok: false, error: 'bad_key', message: 'The connect code is wrong or out of date.' });
    }
    var run = ACTIONS[req.action];
    if (!run || !Object.prototype.hasOwnProperty.call(ACTIONS, req.action)) {
      return reply_({ ok: false, error: 'bad_request', message: 'Unknown action.' });
    }
    return reply_({ ok: true, data: run(req) });
  } catch (err) {
    return reply_({
      ok: false,
      error: (err && err.code) || 'failed',
      message: String((err && err.message) || err),
    });
  }
}

var ACTIONS = {
  list: function () { return readAll_(); },
  add: function (req) { return locked_(function () { return add_(req.row || {}); }); },
  update: function (req) { return locked_(function () { return update_(req.ids || [], req.patch || {}); }); },
  remove: function (req) { return locked_(function () { return remove_(String(req.id || '')); }); },
  lookup: function (req) { return lookup_(String(req.query || ''), req.near); },
  tiktok: function (req) { return tiktok_(String(req.url || '')); },
  mapslink: function (req) { return expandMaps_(String(req.url || '')); },
};

function reply_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

/** Compares every character, so timing does not give away how much of a guess was right. */
function same_(a, b) {
  var diff = a.length ^ b.length;
  for (var i = 0; i < b.length; i++) diff |= (a.charCodeAt(i) || 0) ^ b.charCodeAt(i);
  return diff === 0;
}

function fail_(code, message) {
  var err = new Error(message);
  err.code = code;
  throw err;
}

/** One change at a time, so two phones cannot write over each other. */
function locked_(work) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) fail_('busy', 'The sheet is busy. Try again in a moment.');
  try {
    var out = work();
    SpreadsheetApp.flush();
    return out;
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------- the sheet

function sheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET');
  if (!id) fail_('no_tab', 'Run "setup" in Apps Script first.');
  var s = SpreadsheetApp.openById(id).getSheetByName(TAB);
  if (!s) fail_('no_tab', 'There is no tab called "' + TAB + '" in this sheet.');
  return s;
}

function readAll_() {
  return sheet_().getDataRange().getValues().map(function (row) {
    return row.map(function (v) {
      return Object.prototype.toString.call(v) === '[object Date]' ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd') : v;
    });
  });
}

function columns_(s) {
  var head = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0];
  var map = {};
  head.forEach(function (h, i) {
    var name = String(h).trim().toLowerCase();
    if (name && !(name in map)) map[name] = i + 1;
  });
  if (!map.id || !map.name) fail_('no_headings', 'The first row of "' + TAB + '" needs "id" and "name" headings.');
  return map;
}

function rowsById_(s, idCol) {
  var last = s.getLastRow();
  var map = {};
  if (last < 2) return map;
  s.getRange(2, idCol, last - 1, 1).getValues().forEach(function (r, i) {
    var id = String(r[0]).trim();
    if (id && !(id in map)) map[id] = i + 2;
  });
  return map;
}

/**
 * Text from a caption must never run as a formula. A leading apostrophe makes
 * Sheets keep it as plain text, and the apostrophe itself is not shown.
 */
function safe_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : '';
  if (typeof v === 'boolean') return v;
  if (v === null || v === undefined) return '';
  var text = String(v).slice(0, MAX_TEXT);
  return /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
}

function add_(row) {
  var id = String(row.id || '');
  if (!/^[a-z]{2}-[0-9a-f]{8}$/.test(id) || !String(row.name || '').trim()) {
    fail_('bad_request', 'A new place needs an id and a name.');
  }
  var s = sheet_();
  var cols = columns_(s);
  // The phone resends when a reply is lost. The same id again means it already worked.
  if (rowsById_(s, cols.id)[id]) return { id: id, already: true };

  row.source_tabs = 'App';
  row.added_at = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  if (typeof row.visited !== 'boolean') row.visited = false;
  var cells = [];
  for (var c = 0; c < s.getLastColumn(); c++) cells.push('');
  Object.keys(cols).forEach(function (name) {
    if (Object.prototype.hasOwnProperty.call(row, name)) cells[cols[name] - 1] = safe_(row[name]);
  });
  s.getRange(s.getLastRow() + 1, 1, 1, cells.length).setValues([cells]);
  return { id: id };
}

function update_(ids, patch) {
  var s = sheet_();
  var cols = columns_(s);
  var rows = rowsById_(s, cols.id);
  var found = ids.map(function (id) { return rows[String(id)]; }).filter(Boolean);
  if (!found.length) fail_('not_found', 'That place is no longer in the sheet.');
  Object.keys(patch).forEach(function (name) {
    if (EDITABLE.indexOf(name) < 0) fail_('bad_request', 'The app may not change "' + name + '".');
    if (!cols[name]) return;
    found.forEach(function (r) { s.getRange(r, cols[name]).setValue(safe_(patch[name])); });
  });
  return { updated: found.length };
}

/** Undo for a place just added. Rows you made yourself can only be deleted in the sheet. */
function remove_(id) {
  var s = sheet_();
  var cols = columns_(s);
  var r = rowsById_(s, cols.id)[id];
  if (!r) return { removed: 0 };
  if (!cols.source_tabs || String(s.getRange(r, cols.source_tabs).getValue()) !== 'App') {
    fail_('not_allowed', 'Only places added from the app can be removed here.');
  }
  s.deleteRow(r);
  return { removed: 1 };
}

// ---------------------------------------------------------------- finding places

function lookup_(query, near) {
  query = query.trim().slice(0, 200);
  if (!query) return [];
  var geo = Maps.newGeocoder().setRegion('my').setLanguage('en');
  if (near && isFinite(near.lat) && isFinite(near.lng)) {
    // About 50 km each way. This prefers nearby results without hiding others.
    geo.setBounds(near.lat - 0.45, near.lng - 0.45, near.lat + 0.45, near.lng + 0.45);
  }
  var res = geo.geocode(query);
  if (res.status !== 'OK') return [];
  return res.results.slice(0, 5).map(function (r) {
    return {
      name: isShop_(r) ? r.formatted_address.split(',')[0] : '',
      address: r.formatted_address,
      lat: r.geometry.location.lat,
      lng: r.geometry.location.lng,
      placeId: isShop_(r) ? r.place_id : '',
      area: part_(r, ['sublocality_level_1', 'sublocality', 'neighborhood']),
      city: part_(r, ['locality', 'administrative_area_level_2']),
      exact: isShop_(r) && !r.partial_match,
    };
  });
}

function isShop_(r) {
  return (r.types || []).some(function (t) { return t === 'establishment' || t === 'point_of_interest'; });
}

function part_(r, kinds) {
  for (var k = 0; k < kinds.length; k++) {
    for (var i = 0; i < r.address_components.length; i++) {
      if (r.address_components[i].types.indexOf(kinds[k]) >= 0) return r.address_components[i].long_name;
    }
  }
  return '';
}

// ---------------------------------------------------------------- links

/** Follows redirects by hand, and stops if one leaves the sites allowed here. */
function follow_(url, allowed) {
  for (var hop = 0; hop < 5; hop++) {
    if (!allowed.test(url)) fail_('bad_link', 'That link goes somewhere unexpected.');
    var res = UrlFetchApp.fetch(url, { followRedirects: false, muteHttpExceptions: true });
    var code = res.getResponseCode();
    if (code < 300 || code >= 400) return { url: url, res: res };
    var headers = res.getHeaders();
    var next = headers.Location || headers.location;
    if (!next) return { url: url, res: res };
    url = /^https?:/i.test(next) ? next : url.match(/^https:\/\/[^\/]+/)[0] + next;
  }
  fail_('bad_link', 'That link redirects too many times.');
}

var TIKTOK = /^https:\/\/([a-z0-9-]+\.)?tiktok\.com\//i;
var GOOGLE_MAPS = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl|maps\.google\.com|www\.google\.com|google\.com|consent\.google\.com)\//i;

/**
 * Reads the caption from the video's public page. TikTok has no official way to
 * ask for it, so this can stop working if they change the page. Photo posts do
 * not include their caption at all. Both cases return an empty caption, and the
 * app then asks for the name instead.
 */
function tiktok_(url) {
  var page = follow_(url, TIKTOK);
  var kind = /\/photo\//.test(page.url) ? 'photo' : /\/video\//.test(page.url) ? 'video' : 'other';
  var caption = '';
  if (kind === 'video' && page.res.getResponseCode() === 200) {
    var re = /"desc":("(?:[^"\\]|\\.)*")/g;
    var html = page.res.getContentText();
    var m;
    while (!caption && (m = re.exec(html))) {
      try { caption = JSON.parse(m[1]).trim(); } catch (ignore) { /* not a caption */ }
    }
  }
  return { kind: kind, caption: caption.slice(0, 2200) };
}

/** Turns a short Google Maps share link into the full one, which holds the coordinates. */
function expandMaps_(url) {
  return { url: follow_(url, GOOGLE_MAPS).url };
}
