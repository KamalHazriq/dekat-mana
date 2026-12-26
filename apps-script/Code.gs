/**
 * Dekat: the link between the app and your Google Sheet.
 *
 * `connect/connect.mjs` puts this into the sheet and publishes it. README.md has
 * the steps, and how to do the same by hand.
 *
 * It opens the tab with the app's table and the tabs you type into yourself
 * (OWN_TABS below), and nothing else, although Google's approval screen has no way
 * to say so and asks for all your spreadsheets. Every request must carry the secret
 * key that `setup` makes. The key is stored here, never in the app's code.
 */

var TAB = 'places (1)';

/** The only columns the app may change. */
var EDITABLE = ['name', 'category', 'cuisine', 'price_raw', 'visited', 'visited_at', 'rating', 'lat', 'lng', 'address',
  'geo_confidence', 'google_name', 'place_id', 'google_rating', 'google_reviews', 'primary_type', 'area', 'city',
  'notes', 'source_link', 'hidden'];

/** Columns the app adds to its table when they are first needed. */
var ADDABLE = ['hidden'];

/**
 * The tabs you type into yourself. Columns are found by heading, so they can be
 * moved. A place added in the app is written here too, a tick under Done works
 * both ways, and a name you type here is offered to the app.
 */
var OWN_TABS = [
  { tab: 'Foodies', kinds: ['food', 'cafe'],
    cols: { no: 'no', name: 'name', area: 'area', what: 'food', done: 'done', link: 'link', stars: 'rating', date: 'date' } },
  { tab: 'Activities', kinds: ['activity', 'travel'],
    cols: { no: 'no', name: 'activity name', area: 'area / location', price: 'est. price (rm)', what: 'category / notes', done: 'done', link: 'booking / link', date: 'date' } },
  { tab: 'Date Ideas', kinds: ['date'],
    cols: { no: 'no', name: 'date experience', area: 'area / location', price: 'est. price (rm)', what: 'vibe / category', done: 'done', stars: 'rating' } },
];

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
  var html = '<style>body{font:15px/1.5 Arial,sans-serif;color:#211713;margin:4px 8px}a{display:block;margin:14px 0;padding:13px;border-radius:12px;' +
    'background:#ffc72c;color:#2a1a08;text-align:center;text-decoration:none;font-weight:bold}textarea{width:100%;box-sizing:border-box;height:88px;font:12px monospace}</style>' +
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

var CHANGES = {
  add: function (req) { return add_(req.row || {}, req.from); },
  update: function (req) { return update_(req.ids || [], req.patch || {}); },
  remove: function (req) { return remove_(String(req.id || '')); },
  link: function (req) { return link_(String(req.tab || ''), [].concat(req.keys || []), String(req.id || '-')); },
};

var ACTIONS = {
  list: function () { return sync_().rows; },
  sync: function () { return sync_(); },
  add: function (req) { return locked_(function () { return CHANGES.add(req); }); },
  update: function (req) { return locked_(function () { return CHANGES.update(req); }); },
  remove: function (req) { return locked_(function () { return CHANGES.remove(req); }); },
  link: function (req) { return locked_(function () { return CHANGES.link(req); }); },
  many: function (req) { return locked_(function () { return many_([].concat(req.ops || [])); }); },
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

/**
 * Several changes in one go. Answers with a word for each one it got to: empty when it
 * worked, or why not. It stops after a while, and the phone sends the rest again.
 */
function many_(ops) {
  var said = [];
  var start = Date.now();
  for (var i = 0; i < ops.length && i < 40 && (!i || Date.now() - start < 12000); i++) {
    try {
      var op = ops[i] || {};
      if (!Object.prototype.hasOwnProperty.call(CHANGES, op.action)) fail_('bad_request', 'Unknown action.');
      CHANGES[op.action](op);
      said.push('');
    } catch (err) {
      if (!err || err.code !== 'bad_request') {
        if (i) break;
        throw err;
      }
      said.push(String(err.message));
    }
  }
  return { said: said };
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

function book_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET');
  if (!id) fail_('no_tab', 'Open the sheet and choose Dekat > Connect a phone first.');
  return SpreadsheetApp.openById(id);
}

function sheet_() {
  var s = book_().getSheetByName(TAB);
  if (!s) fail_('no_tab', 'There is no tab called "' + TAB + '" in this sheet.');
  return s;
}

function readAll_() {
  return plainDates_(sheet_().getDataRange().getValues());
}

function plainDates_(rows) {
  return rows.map(function (row) {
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

function add_(row, from) {
  var id = String(row.id || '');
  if (!/^[a-z]{2}-[0-9a-f]{8}$/.test(id) || !String(row.name || '').trim()) {
    fail_('bad_request', 'A new place needs an id and a name.');
  }
  var s = sheet_();
  var cols = columns_(s);
  // The phone resends when a reply is lost. The same id again means it already worked.
  if (rowsById_(s, cols.id)[id]) return { id: id, already: true };
  // Two phones can find the same new name in your tab. The first one adds it.
  if (from) {
    var known = learned_(String(from.tab))[String(from.key)];
    if (known && known !== '-') return { id: known, already: true };
  }

  row.source_tabs = from ? String(from.tab) : 'App';
  row.added_at = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  if (typeof row.visited !== 'boolean') row.visited = false;
  var cells = [];
  for (var c = 0; c < s.getLastColumn(); c++) cells.push('');
  Object.keys(cols).forEach(function (name) {
    if (Object.prototype.hasOwnProperty.call(row, name)) cells[cols[name] - 1] = safe_(row[name]);
  });
  s.getRange(s.getLastRow() + 1, 1, 1, cells.length).setValues([cells]);
  if (from) learn_(String(from.tab), [from.key], id);
  // Your own tab is a copy for you. If it cannot be written, the place is still saved.
  else quietly_(function () { writeOwn_(row); });
  return { id: id };
}

function update_(ids, patch) {
  Object.keys(patch).forEach(function (name) {
    if (EDITABLE.indexOf(name) < 0) fail_('bad_request', 'The app may not change "' + name + '".');
  });
  var s = sheet_();
  ADDABLE.forEach(function (name) {
    if (name in patch && !columns_(s)[name]) s.getRange(1, s.getLastColumn() + 1).setValue(name);
  });
  var cols = columns_(s);
  var rows = rowsById_(s, cols.id);
  var found = ids.map(function (id) { return rows[String(id)]; }).filter(Boolean);
  if (!found.length) fail_('not_found', 'That place is no longer in the sheet.');
  // Which of your own rows these are has to be known before a name changes.
  var own = quietly_(function () { return ownRowsOf_(ids); }) || [];
  Object.keys(patch).forEach(function (name) {
    if (!cols[name]) return;
    found.forEach(function (r) { s.getRange(r, cols[name]).setValue(safe_(patch[name])); });
  });
  quietly_(function () { own.forEach(function (o) { changeOwn_(o, patch); }); });
  return { updated: found.length };
}

/** Takes back a place added in the app. Your own rows are never deleted: the app hides those instead. */
function remove_(id) {
  var s = sheet_();
  var cols = columns_(s);
  var r = rowsById_(s, cols.id)[id];
  if (!r) return { removed: 0 };
  if (!cols.source_tabs || String(s.getRange(r, cols.source_tabs).getValue()) !== 'App') {
    fail_('not_allowed', 'Only places added from the app can be removed here.');
  }
  quietly_(function () { ownRowsOf_([id]).forEach(clearOwn_); });
  s.deleteRow(r);
  return { removed: 1 };
}

// ---------------------------------------------------------------- your own tabs

/** For writing to your own tabs: a problem there is noted, and never loses the change to the app's table. */
function quietly_(work) {
  try {
    return work();
  } catch (err) {
    console.log('Your own tab was not updated: ' + err);
  }
}

/** "Hilir Café, Klang" and "hilir cafe klang" are the same name. */
function plain_(text) {
  return String(text).replace(/&amp;/g, '&').normalize('NFD').replace(/[\u0300-\u036f'’`]/g, '')
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Reads one of your tabs. The headings may sit under a title, so the first rows are searched. */
function openOwn_(book, own) {
  var s = book.getSheetByName(own.tab);
  if (!s) return null;
  var values = plainDates_(s.getDataRange().getValues());
  for (var h = 0; h < Math.min(values.length, 10); h++) {
    var head = values[h].map(function (v) { return String(v).trim().toLowerCase().replace(/^no\.?$/, 'no'); });
    if (head.indexOf(own.cols.name) < 0 || head.indexOf(own.cols.done) < 0) continue;
    var at = {};
    Object.keys(own.cols).forEach(function (k) {
      var i = head.indexOf(own.cols[k]);
      if (i >= 0) at[k] = i;
    });
    var items = [];
    var seen = {};
    for (var r = h + 1; r < values.length; r++) {
      var row = values[r];
      var name = String(row[at.name]).trim();
      if (!name) continue;
      var get = function (k) { return at[k] === undefined ? '' : String(row[at[k]]).trim(); };
      // The same name twice is the same place typed twice, unless the second says it is somewhere else.
      var key = plain_(name).slice(0, 120);
      var area = plain_(get('area'));
      var twins = seen[key] = seen[key] || [];
      var twin = twins.filter(function (t) { return !area || !t.area || t.area === area; })[0];
      if (!twin) {
        twin = { area: area, key: key + (twins.length ? '#' + (twins.length + 1) : '') };
        twins.push(twin);
      }
      var again = twin.used === true;
      twin.used = true;
      key = twin.key;
      items.push({
        tab: own.tab, row: r + 1, key: key, again: again, name: name, area: get('area'), what: get('what'), price: get('price'), date: get('date'),
        // A link is sometimes pasted one column over.
        link: row.map(String).filter(function (v) { return /^https?:\/\//i.test(v.trim()); })[0] || '',
        done: get('done').toLowerCase() === 'true',
        stars: get('stars'),
      });
    }
    return { sheet: s, own: own, at: at, head: h + 1, items: items };
  }
  return null;
}

/**
 * Finds the place each of your rows stands for. One place answers for one row in a
 * tab, so a second branch typed later is seen as new and not taken for the first.
 */
function pair_(opened, places) {
  var known = learned_(opened.own.tab);
  var byId = {};
  places.forEach(function (p) { byId[p.id] = p; });
  // A place you know by two names still answers to its own.
  var named = {};
  var taken = {};
  var out = opened.items.map(function (item) {
    var id = Object.prototype.hasOwnProperty.call(known, item.key) ? known[item.key] : '';
    if (id && byId[id]) {
      taken[id] = true;
      if (byId[id].plain === plain_(item.name)) named[id] = true;
    }
    return { item: item, id: id };
  });
  function pass(used, fits) {
    out.forEach(function (o) {
      if (o.id || o.item.again) return;
      var name = plain_(o.item.name);
      var best = null;
      places.forEach(function (p) {
        if (!used[p.id] && fits(name, p.plain) && (!best || p.plain.length > best.plain.length)) best = p;
      });
      if (!best) return;
      o.id = best.id;
      taken[best.id] = named[best.id] = true;
    });
  }
  pass(named, function (a, b) { return a === b; });
  pass(taken, function (a, b) { return b.length > 3 && a.indexOf(b + ' ') === 0; });
  pass(taken, function (a, b) { return a.length > 4 && b.indexOf(a + ' ') === 0; });
  out.forEach(function (o) {
    if (o.item.again) o.id = out.filter(function (x) { return x.item.key === o.item.key; })[0].id;
  });
  return out;
}

function placesOf_(rows) {
  var head = rows[0].map(function (h) { return String(h).trim().toLowerCase(); });
  var id = head.indexOf('id');
  var name = head.indexOf('name');
  if (id < 0 || name < 0) fail_('no_headings', 'The first row of "' + TAB + '" needs "id" and "name" headings.');
  var out = [];
  rows.forEach(function (r, i) {
    if (i && String(r[id]).trim()) out.push({ id: String(r[id]).trim(), plain: plain_(r[name]), row: r });
  });
  return { head: head, list: out };
}

/** The app's table with your own tabs laid over it, and the names in your tabs it does not have yet. */
function sync_() {
  var rows = readAll_();
  var places = placesOf_(rows);
  var at = function (name) { return places.head.indexOf(name); };
  var byId = {};
  places.list.forEach(function (p) { byId[p.id] = p.row; });
  var fresh = [];
  var tabs = {};
  var done = {};
  var book = book_();
  OWN_TABS.forEach(function (own) {
    var opened = quietly_(function () { return openOwn_(book, own); });
    if (!opened) return;
    tabs[own.tab] = [];
    pair_(opened, places.list).forEach(function (o) {
      if (!o.id) {
        if (!o.item.again) fresh.push({ tab: own.tab, key: o.item.key, name: o.item.name, area: o.item.area, what: o.item.what, price: o.item.price,
          link: o.item.link, done: o.item.done, category: own.kinds[0] });
        return;
      }
      var row = byId[o.id];
      if (!row) return;
      tabs[own.tab].push(o.id);
      // Your tick is what counts. A place in two of your tabs is done if either says so.
      if (opened.at.done !== undefined) done[o.id] = !!done[o.id] || o.item.done;
      [['price_raw', 'price'], ['source_link', 'link'], ['area', 'area']].forEach(function (f) {
        if (at(f[0]) >= 0 && String(row[at(f[0])]).trim() === '' && o.item[f[1]]) row[at(f[0])] = o.item[f[1]];
      });
      var stars = (o.item.stars.match(/★/g) || []).length || parseInt(o.item.stars, 10) || 0;
      if (at('rating') >= 0 && stars > 0 && stars <= 5) row[at('rating')] = stars;
    });
  });
  if (at('visited') >= 0) Object.keys(done).forEach(function (id) { byId[id][at('visited')] = done[id]; });
  return { rows: rows, fresh: fresh.slice(0, 400), tabs: tabs };
}

/** Which of your own rows stand for these places. */
function ownRowsOf_(ids) {
  var places = placesOf_(readAll_()).list;
  var book = book_();
  var out = [];
  OWN_TABS.forEach(function (own) {
    var opened = openOwn_(book, own);
    if (!opened) return;
    pair_(opened, places).forEach(function (o) {
      if (o.id && ids.indexOf(o.id) >= 0) out.push({ opened: opened, item: o.item, id: o.id });
    });
  });
  return out;
}

function stars_(n) {
  n = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
  return n ? '★★★★★☆☆☆☆☆'.slice(5 - n, 10 - n) : '';
}

/** Copies a change to your own row. Words you typed yourself are only replaced when the app showed those same words. */
function changeOwn_(o, patch) {
  var at = o.opened.at;
  var set = function (k, v) {
    if (at[k] !== undefined) o.opened.sheet.getRange(o.item.row, at[k] + 1).setValue(safe_(v));
  };
  if ('visited' in patch) {
    set('done', patch.visited === true);
    if (patch.visited === true && patch.visited_at && !o.item.date) set('date', patch.visited_at);
  }
  if ('rating' in patch) set('stars', stars_(patch.rating));
  if ('source_link' in patch && patch.source_link && !o.item.link) set('link', patch.source_link);
  if ('price_raw' in patch && patch.price_raw && patch.price_raw !== o.item.price) set('price', patch.price_raw);
  if ('area' in patch && patch.area && !o.item.area) set('area', patch.area);
  // Your spelling stays. The app remembers that it is this place.
  if ('name' in patch && plain_(patch.name) !== plain_(o.item.name)) learn_(o.opened.own.tab, [o.item.key], o.id);
}

function writeOwn_(row) {
  var own = OWN_TABS.filter(function (t) { return t.kinds.indexOf(String(row.category)) >= 0; })[0];
  var opened = own && openOwn_(book_(), own);
  if (!opened) return;
  var s = opened.sheet;
  var last = opened.items.length ? opened.items[opened.items.length - 1].row : opened.head;
  if (last + 1 > s.getMaxRows()) s.insertRowAfter(last);
  var width = s.getLastColumn();
  if (opened.items.length) {
    // The new row looks like the one above it, tick box included.
    var above = s.getRange(last, 1, 1, width);
    above.copyTo(s.getRange(last + 1, 1, 1, width), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    above.copyTo(s.getRange(last + 1, 1, 1, width), SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
  }
  var set = function (k, v) {
    if (opened.at[k] !== undefined && v !== '' && v !== undefined) s.getRange(last + 1, opened.at[k] + 1).setValue(safe_(v));
  };
  var no = opened.items.length && opened.at.no !== undefined ? Number(s.getRange(last, opened.at.no + 1).getValue()) : 0;
  if (isFinite(no)) set('no', no + 1);
  set('name', row.name);
  set('area', row.area || row.city);
  set('what', row.cuisine || row.primary_type);
  set('price', row.price_raw);
  set('link', row.source_link);
  set('done', row.visited === true);
}

/** Empties the row the app wrote. The row itself stays, so nothing below it moves. */
function clearOwn_(o) {
  Object.keys(o.opened.at).forEach(function (k) {
    o.opened.sheet.getRange(o.item.row, o.opened.at[k] + 1).setValue(k === 'done' ? false : '');
  });
}

// What the app has learned about names in your tabs: which place each one is, or "-" to leave it out.
// Script properties hold 9 KB each, so a long list is kept in pieces.

function learned_(tab) {
  var props = PropertiesService.getScriptProperties();
  var text = '';
  for (var i = 0; ; i++) {
    var part = props.getProperty('NAMES:' + tab + ':' + i);
    if (!part) break;
    text += part;
  }
  try {
    return text ? JSON.parse(text) : {};
  } catch (err) {
    return {};
  }
}

/** Another name for a place. The rows that already stood for it keep doing so. */
function link_(tab, keys, id) {
  var own = OWN_TABS.filter(function (t) { return t.tab === tab; })[0];
  var opened = own && id !== '-' && openOwn_(book_(), own);
  var before = !opened ? [] : pair_(opened, placesOf_(readAll_()).list)
    .filter(function (o) { return o.id === id; })
    .map(function (o) { return o.item.key; });
  return learn_(tab, before.concat(keys), id);
}

function learn_(tab, keys, id) {
  if (!OWN_TABS.some(function (t) { return t.tab === tab; })) fail_('bad_request', 'Unknown tab.');
  if (id !== '-' && !/^[a-z]{2}-[0-9a-f]{8}$/.test(id)) fail_('bad_request', 'Unknown place.');
  var all = learned_(tab);
  keys.slice(0, 400).forEach(function (k) {
    var key = String(k).slice(0, 130);
    if (key) all[key] = id;
  });
  var props = PropertiesService.getScriptProperties();
  var text = JSON.stringify(all);
  var i = 0;
  // Characters outside ASCII take up to three bytes, so pieces are kept well under the limit.
  for (; i * 2800 < text.length; i++) props.setProperty('NAMES:' + tab + ':' + i, text.slice(i * 2800, (i + 1) * 2800));
  props.deleteProperty('NAMES:' + tab + ':' + i);
  return { learned: keys.length };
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
 * Reads what a TikTok's public page says: the caption, the place it is tagged with,
 * the words on screen and the spoken words. TikTok has no official way to ask for
 * these, so this can stop working if they change the page. Then every field comes
 * back empty, and the app asks for the name instead.
 */
function tiktok_(url) {
  var out = { kind: 'other', id: '', caption: '', author: '', place: null, onScreen: [], spoken: '', handles: [], cover: '' };
  var first = follow_(url, TIKTOK);
  var m = first.url.match(/\/(video|photo)\/(\d+)/);
  if (!m) return out;
  out.kind = m[1];
  out.id = m[2];
  // A photo post hides its caption on its own page, but not when asked for as a video.
  var page = first;
  if (m[1] === 'photo' || first.res.getResponseCode() !== 200) page = follow_('https://www.tiktok.com/@x/video/' + m[2], TIKTOK);
  var data = page.res.getContentText().match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
  var item = null;
  try {
    item = JSON.parse(data[1]).__DEFAULT_SCOPE__['webapp.video-detail'].itemInfo.itemStruct;
  } catch (err) {
    return out;
  }
  if (!item) return out;
  var text = function (v, max) { return typeof v === 'string' ? v.trim().slice(0, max) : ''; };
  out.caption = text(item.desc, 2200);
  out.author = text(item.author && item.author.uniqueId, 60);
  if (item.poi && item.poi.name) {
    out.place = { name: text(item.poi.name, 160), address: text(item.poi.address, 300), type: text(item.poi.ttTypeNameTiny, 60) };
  }
  (item.stickersOnItem || []).forEach(function (s) {
    (s.stickerText || []).forEach(function (t) { if (text(t, 1)) out.onScreen.push(text(t, 300)); });
  });
  (item.textExtra || []).forEach(function (t) { if (t.userUniqueId) out.handles.push(text(t.userUniqueId, 60)); });
  var photos = item.imagePost && item.imagePost.images;
  try {
    out.cover = photos && photos.length ? photos[0].imageURL.urlList[0] : item.video.cover || item.video.originCover;
  } catch (err) { /* no picture */ }
  if (!TIKTOK_FILES.test(out.cover)) out.cover = '';
  out.spoken = quietly_(function () { return subtitles_((item.video && item.video.subtitleInfos) || []); }) || '';
  return out;
}

var TIKTOK_FILES = /^https:\/\/[a-z0-9.-]+\.(tiktok|tiktokcdn|tiktokcdn-us|tiktokcdn-eu|tiktokv|tiktokv-us|tiktokv-eu)\.(com|us|eu)\//i;

function subtitles_(infos) {
  // The original words name the shop. A translation turns "Brek Laju" into "Speed Brake".
  var best = infos.filter(function (s) { return s.Source === 'ASR'; })[0] || infos[0];
  if (!best || !TIKTOK_FILES.test(best.Url)) return '';
  var res = UrlFetchApp.fetch(best.Url, { followRedirects: false, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return '';
  return res.getContentText().replace(/^WEBVTT.*$/m, '').replace(/^.*-->.*$/gm, '').replace(/\s+/g, ' ').trim().slice(0, 3000);
}

/** Turns a short Google Maps share link into the full one, which holds the coordinates. */
function expandMaps_(url) {
  return { url: follow_(url, GOOGLE_MAPS).url };
}
