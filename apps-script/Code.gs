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
  'notes', 'source_link', 'hidden', 'review', 'plan_at', 'earlier_visits', 'hours'];

/** Columns the app adds to its table when they are first needed. */
var ADDABLE = ['hidden', 'review', 'plan_at', 'earlier_visits', 'hours', 'people'];

/**
 * What belongs to one person. For you these are the ordinary columns. For somebody you
 * share the list with, they go under their name in the "people" column, so nobody's
 * stars replace anybody else's.
 */
var PERSONAL = ['visited', 'visited_at', 'rating', 'review', 'earlier_visits'];
var MOST_PEOPLE = 10;

/**
 * The tabs you type into yourself. Columns are found by heading, so they can be
 * moved. A place added in the app is written here too, a tick under Done works
 * both ways, and a name you type here is offered to the app. A date beside a tick
 * is the day you went. Without a tick it is the day you plan to go.
 */
var OWN_TABS = [
  { tab: 'Foodies', kinds: ['food', 'cafe'],
    cols: { no: 'no', name: 'name', area: 'area', what: 'food', done: 'done', link: 'link', stars: 'rating', date: 'date' } },
  { tab: 'Activities', kinds: ['activity', 'travel'],
    cols: { no: 'no', name: 'activity name', area: 'area / location', price: 'est. price (rm)', what: 'category / notes', done: 'done', link: 'booking / link', date: 'date' } },
  { tab: 'Date Ideas', kinds: ['date'],
    cols: { no: 'no', name: 'date experience', area: 'area / location', price: 'est. price (rm)', what: 'vibe / category', done: 'done', stars: 'rating', date: 'date planned' } },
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
    .addItem('Find trending places', 'turnOnTrending')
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
  var props = PropertiesService.getScriptProperties();
  props.setProperty('KEY', newKey_());
  props.deleteProperty('PEOPLE');
  props.deleteProperty('DROP');
  connectPhone();
}

function newKey_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

// ---------------------------------------------------------------- requests

function doGet(e) {
  if (e && e.parameter && typeof e.parameter.drop === 'string') {
    return ContentService.createTextOutput(drop_(e.parameter.drop, String(e.queryString || ''))).setMimeType(ContentService.MimeType.TEXT);
  }
  return reply_({ ok: true, data: 'Dekat is running. Open the app to use it.' });
}

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var who = whose_(req.key);
    if (who === null) {
      return reply_({ ok: false, error: 'bad_key', message: 'The connect code is wrong or out of date.' });
    }
    var run = ACTIONS[req.action];
    if (!run || !Object.prototype.hasOwnProperty.call(ACTIONS, req.action)) {
      return reply_({ ok: false, error: 'bad_request', message: 'Unknown action.' });
    }
    return reply_({ ok: true, data: run(req, who) });
  } catch (err) {
    return reply_({
      ok: false,
      error: (err && err.code) || 'failed',
      message: String((err && err.message) || err),
    });
  }
}

/** Whose key this is: '' for yours, a name for somebody you share with, or null for nobody's. */
function whose_(key) {
  var props = PropertiesService.getScriptProperties();
  var mine = props.getProperty('KEY');
  if (!mine || typeof key !== 'string') return null;
  if (same_(key, mine)) return '';
  var all = people_();
  var found = null;
  Object.keys(all).forEach(function (name) { if (same_(key, all[name].key)) found = name; });
  return found;
}

var CHANGES = {
  // New names in your own tabs are for you to decide about, not for somebody you share the list with.
  add: function (req, who) { if (req.from || req.drop) onlyMe_(who); return add_(req.row || {}, req.from, who, req.drop); },
  update: function (req, who) { return update_([].concat(req.ids || []), req.patch || {}, who, req.stamps, who ? '' : req.took); },
  remove: function (req, who) { return remove_(String(req.id || ''), who, req.stamps); },
  link: function (req, who) { onlyMe_(who); return link_(String(req.tab || ''), [].concat(req.keys || []), String(req.id || '-')); },
  dropped: function (req, who) { onlyMe_(who); return dropped_([].concat(req.ids || [])); },
};

var ACTIONS = {
  list: function (req, who) { return sync_(who).rows; },
  sync: function (req, who) { return sync_(who); },
  add: function (req, who) { return locked_(function () { return CHANGES.add(req, who); }); },
  update: function (req, who) { return locked_(function () { return CHANGES.update(req, who); }); },
  remove: function (req, who) { return locked_(function () { return CHANGES.remove(req, who); }); },
  link: function (req, who) { return locked_(function () { return CHANGES.link(req, who); }); },
  dropped: function (req, who) { return locked_(function () { return CHANGES.dropped(req, who); }); },
  dropkey: function (req, who) { onlyMe_(who); return alone_(function () { return dropKey_(req.fresh === true); }); },
  many: function (req, who) { return locked_(function () { return many_([].concat(req.ops || []), who); }); },
  lookup: function (req) { return lookup_(String(req.query || ''), req.near); },
  tiktok: function (req) { return tiktok_(String(req.url || '')); },
  youtube: function (req) { return youtube_(String(req.url || '')); },
  mapslink: function (req) { return expandMaps_(String(req.url || '')); },
  // These are paid for with your own Claude key, so only your phones can start them.
  trending: function (req, who) { return trending_(req, who); },
  hours: function (req, who) { return who ? { state: 'off' } : hours_(req); },
  people: function (req, who) { onlyMe_(who); return { me: owner_(), people: Object.keys(people_()) }; },
  invite: function (req, who) { onlyMe_(who); return locked_(function () { return invite_(req.name, req.me); }); },
  uninvite: function (req, who) { onlyMe_(who); return locked_(function () { return uninvite_(String(req.name || '')); }); },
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

function onlyMe_(who) {
  if (who) fail_('not_allowed', 'Only the person whose sheet it is can do that.');
}

/** The people you share the list with, each with a key of their own, so one can be taken off without the others noticing. */
function people_() {
  try {
    return JSON.parse(PropertiesService.getScriptProperties().getProperty('PEOPLE') || '{}');
  } catch (err) {
    return {};
  }
}

function owner_() {
  return PropertiesService.getScriptProperties().getProperty('OWNER') || '';
}

function personName_(text) {
  var name = String(text || '').replace(/\s+/g, ' ').trim();
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'\u2019-]{0,29}$/u.test(name)) fail_('bad_request', 'Write a name of up to 30 letters.');
  return name;
}

/** Asking again for the same name gives the same key, so a lost link can be sent again. */
function invite_(name, me) {
  name = personName_(name);
  var props = PropertiesService.getScriptProperties();
  if (me) props.setProperty('OWNER', personName_(me));
  if (plain_(name) === plain_(owner_())) fail_('bad_request', 'That is your own name. Write theirs.');
  var all = people_();
  var known = Object.keys(all).filter(function (n) { return plain_(n) === plain_(name); })[0];
  if (!known) {
    if (Object.keys(all).length >= MOST_PEOPLE) fail_('bad_request', 'A list can be shared with ' + MOST_PEOPLE + ' people.');
    all[name] = { key: newKey_() };
    props.setProperty('PEOPLE', JSON.stringify(all));
    known = name;
  }
  return { name: known, me: owner_(), key: all[known].key };
}

/** Their phone stops working at once. What they wrote about places stays in the sheet. */
function uninvite_(name) {
  var all = people_();
  if (Object.prototype.hasOwnProperty.call(all, name)) delete all[name];
  PropertiesService.getScriptProperties().setProperty('PEOPLE', JSON.stringify(all));
  return { people: Object.keys(all) };
}

/** Splits a change into what is shared and what is this person's own. */
function split_(patch, who) {
  var out = { shared: {}, own: null };
  Object.keys(patch).forEach(function (name) {
    if (who && PERSONAL.indexOf(name) >= 0) (out.own = out.own || {})[name] = typeof patch[name] === 'string' ? patch[name].slice(0, MAX_TEXT) : patch[name];
    else out.shared[name] = patch[name];
  });
  return out;
}

/** Writes one person's visit and stars into the "people" cell of a row. */
function writePerson_(s, row, who, own) {
  addColumns_(s, { people: '' });
  var cell = s.getRange(row, columns_(s).people);
  var all = {};
  try { all = JSON.parse(cell.getValue() || '{}') || {}; } catch (err) { /* written over by hand */ }
  var mine = Object.prototype.hasOwnProperty.call(all, who) ? all[who] : {};
  Object.keys(own).forEach(function (k) {
    if (own[k] === '' || own[k] === false || own[k] === null) delete mine[k];
    else mine[k] = own[k];
  });
  if (Object.keys(mine).length) all[who] = mine;
  else delete all[who];
  cell.setValue(Object.keys(all).length ? JSON.stringify(all) : '');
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
function many_(ops, who) {
  var said = [];
  var start = Date.now();
  // What this phone itself wrote in here a moment ago is no news to it.
  var own = {};
  for (var i = 0; i < ops.length && i < 40 && (!i || Date.now() - start < 12000); i++) {
    try {
      var op = ops[i] || {};
      if (!Object.prototype.hasOwnProperty.call(CHANGES, op.action)) fail_('bad_request', 'Unknown action.');
      var stamps = op.stamps || {};
      Object.keys(stamps).forEach(function (id) { if (own[id] === true) delete stamps[id]; });
      var did = CHANGES[op.action](op, who);
      Object.keys(stamps).forEach(function (id) { own[id] = true; });
      if (op.action === 'add') own[op.row.id] = !did.already;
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

/** One change at a time. What a phone read before its turn may be old by then: see `unchanged_`. */
function locked_(work) {
  return alone_(function () {
    var out = work();
    SpreadsheetApp.flush();
    return out;
  });
}

/** The same for work that does not touch the spreadsheet. */
function alone_(work) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) fail_('busy', 'The sheet is busy. Try again in a moment.');
  try {
    return work();
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------- links from the share menu

/**
 * A phone's share menu sends a link here, and it waits until the app reads it. The key for this is in the address, where it
 * is easier to see than the others, so it can add a link and nothing else.
 */
function dropKey_(fresh) {
  var props = PropertiesService.getScriptProperties();
  if (fresh || !props.getProperty('DROP')) props.setProperty('DROP', newKey_());
  return { key: props.getProperty('DROP') };
}

var MOST_DROPS = 40;
/** Google keeps 9 KB in one property. */
var DROPS_ROOM = 9000;
var MAX_LINK = 300;

/** Answers with one sentence for the phone to show. It never says anything about the list, or what went wrong inside. */
function drop_(key, query) {
  try {
    var mine = PropertiesService.getScriptProperties().getProperty('DROP');
    if (!mine || !same_(key, mine)) return 'This address does not work any more. In Dekat, open Settings, then Share from other apps.';
    // The link comes last and may hold an & of its own, so it is not read from the parts Google makes.
    var at = query.search(/(^|&)link=/);
    var link = at < 0 ? '' : shared_(query.slice(query.indexOf('link=', at) + 5));
    if (!link) return 'Dekat does not know this kind of link.';
    if (link.length > MAX_LINK) return 'That link is too long. Paste it into Dekat instead.';
    return alone_(function () {
      var all = drops_();
      if (all.some(function (d) { return d.link === link; })) return 'That link is already waiting.';
      var more = JSON.stringify(all.concat({ id: newKey_().slice(0, 8), link: link, at: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd') }));
      // A link is plain ASCII by now, so letters are bytes.
      if (all.length >= MOST_DROPS || more.length > DROPS_ROOM) return all.length + ' links are waiting. Open Dekat first.';
      PropertiesService.getScriptProperties().setProperty('DROPS', more);
      return 'Saved. Dekat reads it when you open it.';
    });
  } catch (err) {
    return err && err.code === 'busy' ? 'Dekat is busy. Share it again in a moment.' : 'Dekat could not save that. Share it again in a moment.';
  }
}

/** The links that wait, oldest first. */
function drops_() {
  try {
    return JSON.parse(PropertiesService.getScriptProperties().getProperty('DROPS') || '[]').filter(function (d) { return d && d.id && d.link; });
  } catch (err) {
    return [];
  }
}

/** These are dealt with. Saying so twice does no harm. */
function dropped_(ids) {
  var all = drops_();
  var left = all.filter(function (d) { return ids.indexOf(d.id) < 0; });
  if (left.length < all.length) PropertiesService.getScriptProperties().setProperty('DROPS', JSON.stringify(left));
  return { dropped: all.length - left.length };
}

/** Finds the link in what a phone sent, which may be encoded or not, and may be a whole sentence. */
function shared_(text) {
  // A new line ends a link, also when only the spaces and lines were encoded.
  var link = cleanLink_(text.replace(/%0[ad]/gi, ' '));
  if (link) return link;
  try {
    return cleanLink_(decodeURIComponent(text.replace(/%(?![0-9a-f]{2})/gi, '%25')));
  } catch (err) {
    return '';
  }
}

/** The same sites as src/lib/links.ts in the app. Only what is needed to open the link is kept, and nothing that says who shared it. */
function cleanLink_(text) {
  var m = text.match(/https?:\/\/((?:[\w-]+\.)?tiktok\.com\/[\w@][\w.@\/-]*)/i) ||
    text.match(/https?:\/\/((?:www\.)?instagram\.com\/(?:[\w.]+\/)?(?:p|reels?|tv|share)\/\w[\w\/-]*)/i) ||
    text.match(/https?:\/\/((?:(?:www|m|music)\.)?youtube\.com\/(?:shorts|live)\/[\w-]+|youtu\.be\/[\w-]+)/i) ||
    text.match(/https?:\/\/(maps\.app\.goo\.gl\/[\w-]+|goo\.gl\/maps\/[\w-]+)/i);
  if (m) return https_(m[1].replace(/\.+$/, ''));
  m = text.match(/https?:\/\/((?:(?:www|m|music)\.)?youtube\.com\/watch)\?(?:[^\s"'<>#]*?&)?(v=[\w-]+)/i);
  if (m) return https_(m[1] + '?' + m[2]);
  // A long Google Maps link holds the name and the spot, so all of it is kept but the parts that only count visits.
  m = text.match(/https?:\/\/((?:maps\.google\.(?:com(?:\.[a-z]{2})?|co\.[a-z]{2}|[a-z]{2})(?=[\/?])|(?:www\.)?google\.(?:com(?:\.[a-z]{2})?|co\.[a-z]{2}|[a-z]{2})\/maps(?=[\/?]))[^\s"'<>#]*)/i);
  if (!m) return '';
  var parts = m[1].split('?');
  var asks = parts.slice(1).join('?').split('&').filter(function (p) { return p && !/^(utm_\w+|g_st|g_ep|entry|authuser|hl|shorturl|skid|coh|tts)=/i.test(p); });
  return https_(parts[0] + (asks.length ? '?' + asks.join('&') : '')).replace(/[^\x21-\x7e]+/g, encodeURIComponent);
}

function https_(rest) {
  var end = rest.search(/[\/?]/);
  return 'https://' + rest.slice(0, end).toLowerCase() + rest.slice(end);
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
 * What a row says about visits and whether it is on the list, in a few letters. The phone gets it with the list and gives it back
 * with a change that it made from what it read.
 */
function stamp_(head, cells) {
  var text = JSON.stringify(PERSONAL.concat('people', 'hidden').map(function (name) {
    var at = head.indexOf(name);
    return at < 0 ? '' : String(cells[at]).trim();
  }));
  var a = 5381;
  var b = 52711;
  for (var i = 0; i < text.length; i++) {
    a = Math.imul(a, 33) ^ text.charCodeAt(i);
    b = Math.imul(b, 31) ^ text.charCodeAt(i);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/**
 * Stops a change when another phone has written about the same visit since this one read it. The phone then reads again, puts both
 * together and asks once more. It gives a stamp for each row the change is for, and '-' for one that it did not find. An older app
 * gives none, and its change is taken as it comes.
 */
function unchanged_(s, rows, stamps) {
  var ids = Object.keys(stamps || {});
  if (!ids.length) return;
  var width = s.getLastColumn();
  var head = s.getRange(1, 1, 1, width).getValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
  ids.forEach(function (id) {
    var now = rows[id] ? stamp_(head, plainDates_(s.getRange(rows[id], 1, 1, width).getValues())[0]) : '-';
    if (now !== stamps[id]) fail_('changed', 'Another phone wrote about this place a moment ago.');
  });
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
  // "10-15" and "24/7" would turn into days, so they are kept as words too. A day the app writes begins with its year.
  return /^[=+\-@\t\r]/.test(text) || /^\d{1,2}\s*[-\/.]\s*\d{1,2}(\s*[-\/.]\s*\d{2,4})?$/.test(text) && !/^\d+\.\d+$/.test(text) ? "'" + text : text;
}

function addColumns_(s, row) {
  ADDABLE.forEach(function (name) {
    if (!(name in row) || columns_(s)[name]) return;
    var last = s.getLastColumn();
    // A sheet has only the columns and rows it was given. Past them Google refuses to write.
    if (last + 1 > s.getMaxColumns()) s.insertColumnAfter(last);
    s.getRange(1, last + 1).setValue(name);
  });
}

function add_(row, from, who, drop) {
  var id = String(row.id || '');
  if (!/^[a-z]{2}-[0-9a-f]{8}$/.test(id) || !String(row.name || '').trim()) {
    fail_('bad_request', 'A new place needs an id and a name.');
  }
  if (from && !OWN_TABS.some(function (t) { return t.tab === String(from.tab); })) fail_('bad_request', 'Unknown tab.');
  delete row.people;
  var parts = split_(row, who);
  row = parts.shared;
  var s = sheet_();
  addColumns_(s, row);
  var cols = columns_(s);
  // The phone resends when a reply is lost. The same id again means it already worked.
  var there = rowsById_(s, cols.id)[id];
  // Another phone read the same link and has dealt with it. The link itself stays here until `dropped`: one post can bring several places.
  // Nobody asked for this place, so it does not bring back one that was taken off meanwhile either.
  if (drop && !drops_().some(function (d) { return d.id === drop; })) return { id: id, already: true };
  if (there) {
    // Or that a place which was only hidden is wanted back.
    if (cols.hidden && String(s.getRange(there, cols.hidden).getValue()).toLowerCase() === 'true') s.getRange(there, cols.hidden).setValue('');
    return { id: id, already: true };
  }
  // Two phones can find the same new name in your tab. The first one adds it.
  if (from) {
    var names = learned_(String(from.tab));
    var known = Object.prototype.hasOwnProperty.call(names, String(from.key)) ? names[String(from.key)] : '';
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
  var at = s.getLastRow() + 1;
  if (at > s.getMaxRows()) s.insertRowAfter(at - 1);
  s.getRange(at, 1, 1, cells.length).setValues([cells]);
  if (parts.own && (parts.own.visited || parts.own.rating)) writePerson_(s, at, who, parts.own);
  if (from) learn_(String(from.tab), [from.key], id);
  // Your own tab is a copy for you. If it cannot be written, the place is still saved.
  else quietly_(function () { writeOwn_(row); });
  return { id: id };
}

function update_(ids, patch, who, stamps, took) {
  Object.keys(patch).forEach(function (name) {
    if (EDITABLE.indexOf(name) < 0) fail_('bad_request', 'The app may not change "' + name + '".');
  });
  var s = sheet_();
  var parts = split_(patch, who);
  patch = parts.shared;
  addColumns_(s, patch);
  var cols = columns_(s);
  var rows = rowsById_(s, cols.id);
  var found = ids.map(function (id) { return rows[String(id)]; }).filter(Boolean);
  if (!found.length) fail_('not_found', 'That place is no longer in the sheet.');
  unchanged_(s, rows, stamps);
  if (parts.own) writePerson_(s, found[0], who, parts.own);
  if (!Object.keys(patch).length) return { updated: found.length };
  // Which of your own rows these are has to be known before a name changes.
  var own = quietly_(function () { return ownRowsOf_(ids); }) || [];
  Object.keys(patch).forEach(function (name) {
    if (!cols[name]) return;
    found.forEach(function (r) { s.getRange(r, cols[name]).setValue(safe_(patch[name])); });
  });
  quietly_(function () { own.forEach(function (o) { changeOwn_(o, patch, took); }); });
  return { updated: found.length };
}

/** Takes back a place added in the app. What you typed is never emptied: the app hides the place instead. */
function remove_(id, who, stamps) {
  var s = sheet_();
  var cols = columns_(s);
  var rows = rowsById_(s, cols.id);
  var r = rows[id];
  if (!r) return { removed: 0 };
  unchanged_(s, rows, stamps);
  if (!cols.source_tabs || String(s.getRange(r, cols.source_tabs).getValue()) !== 'App') {
    fail_('not_allowed', 'Only places added from the app can be removed here.');
  }
  var own = quietly_(function () { return ownRowsOf_([id]); });
  // A row with somebody else's stars on it is hidden, not deleted, and so is one that somebody else takes off.
  // So is a place that stands in your own tabs in your words, or it would come back as a new name.
  if (who || (cols.people && String(s.getRange(r, cols.people).getValue())) || !own || own.length > 1 || (own[0] && !asWritten_(own[0], rowOf_(s, r, cols)))) {
    addColumns_(s, { hidden: true });
    s.getRange(r, columns_(s).hidden).setValue(true);
    return { removed: 1 };
  }
  quietly_(function () { own.forEach(clearOwn_); });
  s.deleteRow(r);
  return { removed: 1 };
}

function rowOf_(s, r, cols) {
  var cells = plainDates_(s.getRange(r, 1, 1, s.getLastColumn()).getValues())[0];
  var row = {};
  Object.keys(cols).forEach(function (name) { row[name] = String(cells[cols[name] - 1]).trim(); });
  return row;
}

/** Whether a row in your tab still says only what the app wrote there. */
function asWritten_(o, row) {
  var tab = OWN_TABS.filter(function (t) { return t.kinds.indexOf(row.category) >= 0; })[0];
  var said = [['name', row.name], ['area', row.area || row.city], ['what', row.cuisine || row.primary_type], ['price', row.price_raw], ['link', row.source_link],
    ['stars', stars_(row.rating)], ['date', row.visited === 'true' ? row.visited_at : row.plan_at]];
  return Boolean(tab) && tab.tab === o.item.tab && o.item.done === (row.visited === 'true') && said.every(function (f) { return !o.item[f[0]] || o.item[f[0]] === f[1]; });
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
    var seen = Object.create(null);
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
function sync_(who) {
  var rows = readAll_();
  // As the sheet has it, before anything from your own tabs is laid over it.
  var stamps = stamps_(rows);
  // Shown to the phone even before the table has this column of its own.
  if (rows[0].map(function (h) { return String(h).trim().toLowerCase(); }).indexOf('plan_at') < 0) {
    rows.forEach(function (r, i) { r.push(i ? '' : 'plan_at'); });
  }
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
      var day = isDay_(o.item.date) ? at(o.item.done ? 'visited_at' : 'plan_at') : -1;
      if (day >= 0) row[day] = o.item.date;
    });
  });
  if (at('visited') >= 0) Object.keys(done).forEach(function (id) { byId[id][at('visited')] = done[id]; });
  // New names in your own tabs are for you to look at, and so are the links you shared.
  return who ? { rows: rows, stamps: stamps, fresh: [], tabs: {}, who: who, owner: owner_() } : { rows: rows, stamps: stamps, fresh: fresh.slice(0, 400), tabs: tabs, who: '', owner: owner_(), drops: drops_() };
}

function stamps_(rows) {
  var head = rows[0].map(function (h) { return String(h).trim().toLowerCase(); });
  var idCol = head.indexOf('id');
  var out = {};
  rows.forEach(function (row, i) {
    var id = String(row[idCol]).trim();
    if (i && id && !Object.prototype.hasOwnProperty.call(out, id)) out[id] = stamp_(head, row);
  });
  return out;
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

function isDay_(text) {
  return /^\d{4}-\d{1,2}-\d{1,2}$|^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$/.test(text);
}

function stars_(n) {
  n = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
  return n ? '★★★★★☆☆☆☆☆'.slice(5 - n, 10 - n) : '';
}

/** Copies a change to your own row. Words you typed yourself are only replaced when the app showed those same words. */
function changeOwn_(o, patch, took) {
  var at = o.opened.at;
  var set = function (k, v) {
    if (at[k] !== undefined) o.opened.sheet.getRange(o.item.row, at[k] + 1).setValue(safe_(v));
  };
  if ('visited' in patch) set('done', patch.visited === true);
  // One date column does for both: the day you went, or until then the day you plan to go.
  var been = 'visited' in patch ? patch.visited === true : o.item.done;
  var day = been ? patch.visited_at : patch.plan_at;
  // A link pasted into the date column is left where it is.
  if (o.item.date && !isDay_(o.item.date)) day = undefined;
  if (day !== undefined && day !== o.item.date) set('date', day);
  else if ('visited' in patch && !been && o.item.done && isDay_(o.item.date)) set('date', '');
  if ('rating' in patch) set('stars', stars_(patch.rating));
  if ('source_link' in patch && patch.source_link && !o.item.link) set('link', patch.source_link);
  // Undo of a link that the app wrote here a moment ago. A link you typed is never emptied.
  else if (patch.source_link === '' && took && at.link !== undefined && String(o.opened.sheet.getRange(o.item.row, at.link + 1).getValue()).trim() === String(took)) set('link', '');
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
  if (last + 1 > s.getMaxRows() || !isFree_(opened, last + 1)) s.insertRowAfter(last);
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
  set('stars', stars_(row.rating));
  set('date', row.visited === true ? row.visited_at : row.plan_at);
}

/** Whether nothing was typed on a row. A tick box and a number waiting for a name do not count. */
function isFree_(opened, row) {
  return opened.sheet.getRange(row, 1, 1, opened.sheet.getLastColumn()).getValues()[0].every(function (v, i) {
    return typeof v === 'boolean' || i === opened.at.no || String(v).trim() === '';
  });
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
 * Letters that cannot be seen, and those that turn a line around. A name made of them would be a place with nothing to tap on. The one that
 * joins two emoji is kept.
 */
var UNSEEN = /(?![\n\t])[\p{Cc}\p{Cs}\u00ad\u115f\u1160\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\u2800\u3164\ufeff\uffa0]/gu;

/** Words from somebody else's page. Cut last, and never in the middle of an emoji. */
function said_(v, max) {
  return typeof v === 'string' ? v.replace(UNSEEN, '').trim().slice(0, max).replace(/[\ud800-\udbff]$/, '').trim() : '';
}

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
  var text = said_;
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

/**
 * What a YouTube video says about itself, in the same form as a TikTok. The title and who made it come from the address YouTube
 * offers for this. The words below the video are only on its page. When that cannot be read, the title is still there.
 */
function youtube_(url) {
  var m = url.match(/^https:\/\/(?:(?:(?:www|m|music)\.)?youtube\.com\/(?:(?:shorts|live)\/|watch\?(?:[^#]*?&)?v=)|youtu\.be\/)([\w-]{1,20})(?![\w-])/i);
  if (!m) fail_('bad_link', 'That is not a link to a YouTube video.');
  var out = { kind: 'video', id: m[1], caption: '', author: '', place: null, onScreen: [], spoken: '', handles: [], cover: '' };
  // Only these two addresses are asked, and they are not followed anywhere else.
  var page = 'https://www.youtube.com/watch?v=' + m[1];
  var got = UrlFetchApp.fetchAll(['https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(page), page].map(function (u) {
    return { url: u, followRedirects: false, muteHttpExceptions: true };
  }));
  var about = null;
  try {
    about = got[0].getResponseCode() === 200 && JSON.parse(got[0].getContentText());
  } catch (err) { /* not an answer */ }
  if (!about || typeof about.title !== 'string') return out;
  out.author = said_(about.author_name, 60);
  out.cover = 'https://i.ytimg.com/vi/' + m[1] + '/hqdefault.jpg';
  var below = '';
  try {
    var said = got[1].getResponseCode() === 200 && got[1].getContentText().match(/"shortDescription":("[^"\\]*(?:\\.[^"\\]*)*")/);
    if (said) below = JSON.parse(said[1]);
  } catch (err) { /* the title is enough */ }
  out.caption = said_(said_(about.title, 2200) + '\n' + said_(below, 2200), 2200);
  return out;
}

/** Turns a short Google Maps share link into the full one, which holds the coordinates. */
function expandMaps_(url) {
  return { url: follow_(url, GOOGLE_MAPS).url };
}

// ---------------------------------------------------------------- what is trending

/**
 * Claude Haiku searches the web for places people are talking about. It uses your own
 * key from the Claude Console, kept in your private properties: other people who can
 * edit the sheet cannot read it. The only things sent are the topic, the name of the
 * area and today's date. Your list is not.
 */
var CLAUDE = 'https://api.anthropic.com/v1/';
var MODEL = 'claude-haiku-5-5';
/** Each look is five searches at a cent each, so this limits what a day can cost. */
var LOOKS_A_DAY = 20;
/** Opening hours are one or two searches each. */
var HOURS_A_DAY = 60;

var TOPICS = {
  food: 'restaurants, stalls and other places to eat a meal (not cafes)',
  cafe: 'cafes, bakeries, coffee and dessert places',
  activity: 'things to do: attractions, exhibitions, pop-ups, sports, workshops, nature and markets',
  date: 'places for two people to go on a date: something to do together, a view, or a special meal',
};

function turnOnTrending() {
  var ui = SpreadsheetApp.getUi();
  var mine = PropertiesService.getUserProperties();
  var asked = ui.prompt('Find trending places', (mine.getProperty('CLAUDE_KEY') ? 'This is on. Paste a new key to replace yours, or type OFF to turn it off.' :
    'Claude Haiku can search the web for places people are talking about near you.\n\nIt needs your own key from platform.claude.com, under API keys. ' +
    'Each look costs you about 5 cents (US), and there are at most ' + LOOKS_A_DAY + ' a day.') + '\n\nKey:', ui.ButtonSet.OK_CANCEL);
  if (asked.getSelectedButton() !== ui.Button.OK) return;
  var key = asked.getResponseText().trim();
  if (/^off$/i.test(key)) {
    mine.deleteProperty('CLAUDE_KEY');
    ui.alert('Turned off', 'The key is deleted from this sheet. You can also delete it at platform.claude.com.', ui.ButtonSet.OK);
    return;
  }
  // Asking about the model is free, and shows whether the key works.
  var res = /^sk-ant-[\w-]{20,}$/.test(key) && UrlFetchApp.fetch(CLAUDE + 'models/' + MODEL, { headers: claudeHeaders_(key), muteHttpExceptions: true });
  if (!res || res.getResponseCode() !== 200) {
    ui.alert('That key did not work', 'Copy the whole key again. It starts with sk-ant-.', ui.ButtonSet.OK);
    return;
  }
  mine.setProperty('CLAUDE_KEY', key);
  ui.alert('It is on', 'In the app, open Discover and tap Look near you.', ui.ButtonSet.OK);
}

function claudeHeaders_(key) {
  return { 'x-api-key': key, 'anthropic-version': '2026-10-21' };
}

/**
 * A look takes up to a few minutes, and a phone may lose the connection while it
 * waits. So the answer is also kept here for six hours, and the phone can ask for it
 * again with `peek`, which never starts a new look.
 */
function trending_(req, who) {
  var topic = String(req.topic || '');
  var area = String(req.area || '').replace(/[^\p{L}\p{N} ,.'()\/-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!Object.prototype.hasOwnProperty.call(TOPICS, topic) || !area) fail_('bad_request', 'Unknown topic or area.');
  var key = PropertiesService.getUserProperties().getProperty('CLAUDE_KEY');
  if (!key || who) return { state: 'off' };
  var cache = CacheService.getScriptCache();
  var id = topic + ':' + plain_(area);
  if (cache.get('BUSY:' + id)) return { state: 'busy' };
  var kept = req.again ? null : cache.get('DONE:' + id);
  if (kept) return JSON.parse(kept);
  if (req.peek) {
    var why = cache.get('WHY:' + id);
    if (why) fail_('no_trends', why);
    return { state: 'none' };
  }
  countLook_('LOOKS', LOOKS_A_DAY);
  cache.removeAll(['DONE:' + id, 'WHY:' + id]);
  cache.put('BUSY:' + id, '1', 330);
  try {
    var out = look_(topic, area, key);
    cache.put('DONE:' + id, JSON.stringify(out), 21600);
    return out;
  } catch (err) {
    var word = err && err.code === 'no_trends' ? err.message : 'Claude did not answer. Try again in a moment.';
    cache.put('WHY:' + id, word, 600);
    fail_('no_trends', word);
  } finally {
    cache.remove('BUSY:' + id);
  }
}

function countLook_(name, most) {
  var props = PropertiesService.getScriptProperties();
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var was = String(props.getProperty(name) || '').split(' ');
  var n = was[0] === today ? Number(was[1]) || 0 : 0;
  if (n >= most) fail_('no_trends', 'That was ' + most + ' looks today, which is the most in a day. It works again tomorrow.');
  props.setProperty(name, today + ' ' + (n + 1));
}

/**
 * When one place is open, from the web. Only its name and area are sent. The answer is
 * shown to you before it is saved, with the page it came from.
 */
function hours_(req) {
  var tidy = function (v, max) { return String(v || '').replace(/\s+/g, ' ').trim().slice(0, max); };
  var name = tidy(req.name, 120);
  var area = tidy(req.area, 120);
  if (!name) fail_('bad_request', 'Which place?');
  var key = PropertiesService.getUserProperties().getProperty('CLAUDE_KEY');
  if (!key) return { state: 'off' };
  countLook_('HOURS', HOURS_A_DAY);
  var text = { type: 'string' };
  var job = { searches: 0, said: '', tries: 0, open: true, why: '', body: {
    model: MODEL,
    max_tokens: 6000,
    output_config: {
      effort: 'low',
      format: { type: 'json_schema', schema: { type: 'object', additionalProperties: false, required: ['hours', 'source'], properties: { hours: text, source: text } } },
    },
    tools: [{
      type: 'web_search_20260318', name: 'web_search', max_uses: 2, allowed_callers: ['direct'],
      user_location: { type: 'approximate', country: 'MY', timezone: 'Asia/Kuala_Lumpur' },
    }],
    messages: [{
      role: 'user',
      content: 'Search the web for the opening hours of "' + name + '"' + (area ? ' in ' + area : '') + ', Malaysia. Use this branch only, not another one.\n\n' +
        '- hours: in OpenStreetMap form, such as "Mo-Fr 10:00-22:00; Sa,Su 09:00-23:00; Tu off". A plain "10:00-22:00" means every day\n' +
        '- source: the full address of the search result that says so\n' +
        'If no page gives them, or the pages disagree and none is clearly newer, leave both as empty strings. Do not guess.',
    }],
  } };
  var seen = {};
  for (var turn = 0; turn < 5 && job.open; turn++) {
    if (job.tries) Utilities.sleep(3000 * turn);
    claude_([job], key).forEach(function (res) { hear_(job, res, seen); });
  }
  if (job.why) fail_('no_trends', job.why);
  var said = {};
  try { said = JSON.parse(job.said); } catch (err) { /* cut short */ }
  var from = seen[bareUrl_(String(said.source || ''))];
  // Without a page the search really returned, it is a guess.
  return from && said.hours ? { state: 'done', hours: tidy(said.hours, 200), source: from.url } : { state: 'none' };
}

/** Two shorter searches at the same time: quicker than one long one, and if one fails the other still counts. */
var ANGLES = [
  { searches: 3, words: 'Look for new openings, guides, news and event listings from the last few months.' },
  { searches: 2, words: 'Look for what is going viral on TikTok and Instagram and in local news now, in Malay as well as English ("viral", "terbaru", "wajib cuba").' },
];

function look_(topic, area, key) {
  var seen = {};
  var jobs = ANGLES.map(function (angle) {
    return { body: question_(topic, area, angle), searches: 0, said: '', tries: 0, open: true, why: '' };
  });
  for (var turn = 0; turn < 8; turn++) {
    var open = jobs.filter(function (j) { return j.open; });
    if (!open.length) break;
    if (open.some(function (j) { return j.tries; })) Utilities.sleep(4000 * turn);
    claude_(open, key).forEach(function (res, i) { hear_(open[i], res, seen); });
  }

  var word = function (v, max) { return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : ''; };
  var lists = jobs.map(function (j) {
    if (j.why) return [];
    if (!j.searches) j.why = 'The web search did not work this time. Try again in a moment.';
    try {
      return j.searches ? JSON.parse(j.said).places : [];
    } catch (err) {
      j.why = 'Claude’s answer was cut short. Try again.';
      return [];
    }
  });
  // One from each list in turn, so the most talked about of both come first.
  var places = [];
  var names = Object.create(null);
  for (var n = 0; n < 20; n++) {
    lists.forEach(function (list) {
      var p = list[n];
      if (!p) return;
      // Only pages the search really returned are linked to.
      var from = seen[bareUrl_(String(p.source || ''))];
      var name = word(p.name, 120);
      if (!name || !from || names[plain_(name)]) return;
      names[plain_(name)] = true;
      places.push({
        name: name, area: word(p.area, 80), city: word(p.city, 60), what: word(p.what, 40), why: word(p.why, 400), get: word(p.get, 200),
        price: word(p.price, 40), until: word(p.until, 40), source: from.url, title: word(from.title, 140),
      });
    });
  }
  if (!places.length) {
    var failed = jobs.filter(function (j) { return j.why; });
    fail_('no_trends', failed.length ? failed[0].why : 'Nothing trending turned up for ' + area + '. Try a bigger area.');
  }
  return { state: 'done', topic: topic, area: area, at: Date.now(), places: places.slice(0, 14) };
}

function question_(topic, area, angle) {
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var text = { type: 'string' };
  var fields = { name: text, area: text, city: text, what: text, why: text, get: text, price: text, until: text, source: text };
  return {
    model: MODEL,
    max_tokens: 16000,
    output_config: {
      effort: 'medium',
      format: {
        type: 'json_schema',
        schema: {
          type: 'object', additionalProperties: false, required: ['places'],
          properties: { places: { type: 'array', items: { type: 'object', additionalProperties: false, required: Object.keys(fields), properties: fields } } },
        },
      },
    },
    tools: [{
      type: 'web_search_20260318', name: 'web_search', max_uses: angle.searches, allowed_callers: ['direct'],
      user_location: { type: 'approximate', country: 'MY', timezone: 'Asia/Kuala_Lumpur' },
    }],
    system: 'You research places to go in Malaysia for a personal wishlist app. The person reads your answer on a phone and decides where to go this week, so every place must be real, open to the public now, and one you read about in your search results.',
    messages: [{
      role: 'user',
      content: 'Today is ' + today + '. Find what is trending near ' + area + ', Malaysia, for this topic: ' + TOPICS[topic] + '.\n\n' +
        'Search the web before you answer, with ' + angle.searches + ' searches at most. ' + angle.words + ' ' +
        'Prefer places within about 20 km of ' + area + '. Leave out places that have closed and events that are over.\n\n' +
        'Give 6 to 9 places, the most talked about first. For each one:\n' +
        '- name: exactly as it is written on its sign or on Google Maps, without the area\n' +
        '- area: the neighbourhood or mall, and city: the town\n' +
        '- what: the kind of food or activity in one to three words\n' +
        '- why: one or two short plain sentences on why people are talking about it now, with the month if you know it. For food, add what the page says about it being halal or not, only if it says so\n' +
        '- get: what to order or do there\n' +
        '- price: for one person, such as "RM15-30"\n' +
        '- until: the last day, only if it is temporary. Write it like 2027-01-31 when the pages give a day\n' +
        '- source: the full address of the search result you read this in\n' +
        'Leave a field as an empty string when the pages do not say. Do not guess.',
    }],
  };
}

function bareUrl_(url) {
  return url.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[#?].*$/, '').replace(/\/+$/, '');
}

/** Sends every open question at once. A request that never comes back closes them all, and what is already in still counts. */
function claude_(jobs, key) {
  try {
    return UrlFetchApp.fetchAll(jobs.map(function (j) {
      return {
        url: CLAUDE + 'messages', method: 'post', contentType: 'application/json', headers: claudeHeaders_(key), payload: JSON.stringify(j.body),
        muteHttpExceptions: true, timeoutSeconds: 240,
      };
    }));
  } catch (err) {
    console.log('Claude did not come back: ' + err);
    jobs.forEach(function (j) { j.open = false; j.why = 'Claude took too long this time. Try again in a moment.'; });
    return [];
  }
}

/** Takes in one answer. The question stays open when Claude has paused, or when it is worth asking again. */
function hear_(job, res, seen) {
  var code = res.getResponseCode();
  var said = {};
  try { said = JSON.parse(res.getContentText()); } catch (err) { /* not JSON */ }
  if (code === 200) {
    job.tries = 0;
    job.open = said.stop_reason === 'pause_turn';
    if (said.stop_reason === 'refusal') job.why = 'Claude would not answer that. Try another topic.';
    (said.content || []).forEach(function (b) {
      if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
        job.searches++;
        b.content.forEach(function (r) { if (/^https:\/\//i.test(r.url)) seen[bareUrl_(r.url)] = { url: r.url, title: String(r.title || '') }; });
      }
      // With a search in the answer, the last text is the one that holds the places.
      if (b.type === 'text' && b.text) job.said = b.text;
    });
    if (job.open) job.body.messages.push({ role: 'assistant', content: said.content });
    return;
  }
  var why = String((said.error && said.error.message) || '');
  // Search does not know every country. It still works without one.
  if (code === 400 && job.body.tools[0].user_location.country && /user_location|country/i.test(why)) {
    delete job.body.tools[0].user_location.country;
    return;
  }
  if ((code === 429 || code >= 500) && job.tries < 2) {
    job.tries++;
    return;
  }
  console.log('Claude answered ' + code + ': ' + why);
  job.open = false;
  job.why = code === 401 || code === 403 ? 'Claude did not accept your key. In your sheet, choose Dekat, then Find trending places, and paste a new one.'
    : /credit|billing/i.test(why) ? 'Your Claude Console account is out of credit. Add some at platform.claude.com.'
    : /web search/i.test(why) ? 'Web search is turned off in your Claude Console. Turn it on under Settings, Capabilities.'
    : code === 429 || code >= 500 ? 'Claude is busy. Try again in a few minutes.'
    : 'Claude could not do that search.';
}
