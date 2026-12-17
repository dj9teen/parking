/** car-log 9885 운행기록부 자동백업 + 주차 위치 동기화 (구글 시트 웹훅)
 *  배포: https://script.google.com/home/projects/1Xjlxz8prHHRd1Ae9uey9VMT4lpiil_ScpcYymth3ARR9gQdyOi0Cq_4Q/edit
 *  실행: 나(dj9teen@gmail.com) / 액세스: 모든 사용자 / 웹앱 URL은 /exec 로 끝나는 주소
 *
 *  v2 (2026-12-17): 주차 위치(앱=parking) 읽기/쓰기 추가. car-log 기능은 그대로.
 *    GET  ?app=parking              -> { ok, current:{status,floor,zone,memo,car,savedAt}, history:[...] }
 *    POST { app:'parking', action:'save'|'clear', floor, zone, memo, car, savedAt }
 */
var SHEET_ID = '10-Q5TXTdrdaBgQ3GiOBGP6u3AWjnUAq7sylYdMWJfvA';
var TAB = '운행기록';
var HEADER = ['기록ID','날짜','시작시각','종료시각','운행목적','출발지','도착지','주행거리(km)','누적계기판(km)','비고','저장시각'];
var NCOL = HEADER.length;

var PARK_TAB = '주차위치';
var PARK_HEADER = ['상태','층수','구역','메모','차량','저장시각'];
var PARK_NCOL = PARK_HEADER.length;
var PARK_HISTORY = 10;
var PARK_KEEP_ROWS = 200;
var PARK_TRIM_AT = 400;

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (String(p.app || '') === 'parking') {
    try {
      return out_(parkRead_(true));
    } catch (err) {
      return out_({ ok: false, error: String((err && err.message) || err) });
    }
  }
  var sh = sheet_();
  return out_({ ok: true, service: 'car-log-9885-backup', rows: Math.max(0, sh.getLastRow() - 1), at: now_() });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var body = {};
    if (e && e.postData && e.postData.contents) body = JSON.parse(e.postData.contents);
    if (body && String(body.app || '') === 'parking') {
      return out_(parkWrite_(body));
    }
    if (body.action === 'ping') {
      var ps = sheet_();
      return out_({ ok: true, pong: true, rows: Math.max(0, ps.getLastRow() - 1), at: now_() });
    }
    var list = body.records || (body.record ? [body.record] : []);
    if (!list.length) return out_({ ok: false, error: 'no records' });
    var sh = sheet_();
    var index = idIndex_(sh);
    var added = 0, updated = 0;
    for (var i = 0; i < list.length; i++) {
      var row = row_(list[i]);
      var key = String(row[0] || '');
      if (key && index[key]) {
        sh.getRange(index[key], 1, 1, NCOL).setValues([row]);
        updated++;
      } else {
        sh.appendRow(row);
        if (key) index[key] = sh.getLastRow();
        added++;
      }
    }
    SpreadsheetApp.flush();
    return out_({ ok: true, added: added, updated: updated, at: now_() });
  } catch (err) {
    return out_({ ok: false, error: String((err && err.message) || err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

/* ---------- 운행기록부 (car-log) ---------- */

function sheet_() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sh = ss.getSheetByName(TAB);
  if (!sh) sh = ss.insertSheet(TAB);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, NCOL).setValues([HEADER]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function idIndex_(sh) {
  var map = {};
  var n = sh.getLastRow();
  if (n < 2) return map;
  var ids = sh.getRange(2, 1, n - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (ids[i][0]) map[String(ids[i][0])] = i + 2;
  }
  return map;
}

function row_(r) {
  var km = (r.km === null || r.km === undefined || r.km === '') ? '' : Number(r.km);
  var odo = (r.odo === null || r.odo === undefined || r.odo === '') ? '' : Number(r.odo);
  return [ r.id || '', r.date || '', r.start || '', r.end || '', r.purpose || '', r.from || '', r.to || '', km, odo, r.note || '', r.savedAt || now_() ];
}

/* ---------- 주차 위치 (parking) ---------- */

function parkSheet_() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sh = ss.getSheetByName(PARK_TAB);
  if (!sh) {
    sh = ss.insertSheet(PARK_TAB);
  }
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, PARK_NCOL).setValues([PARK_HEADER]);
    sh.setFrozenRows(1);
  } else if (sh.getLastRow() === 1 && !String(sh.getRange(1, 1).getValue() || '').trim()) {
    sh.getRange(1, 1, 1, PARK_NCOL).setValues([PARK_HEADER]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function parkRows_(sh) {
  var n = sh.getLastRow();
  var out = [];
  if (n < 2) return out;
  var vals = sh.getRange(2, 1, n - 1, PARK_NCOL).getValues();
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var status = String(r[0] || '').trim().toLowerCase();
    if (!status) continue;
    var savedAt = isoSeoul_(r[5]);
    out.push({
      row: i + 2,
      status: status,
      floor: String(r[1] || '').trim(),
      zone: String(r[2] || '').trim(),
      memo: String(r[3] || '').trim(),
      car: String(r[4] || '').trim(),
      savedAt: savedAt,
      ms: timeMs_(savedAt)
    });
  }
  return out;
}

function parkRead_(withSheet) {
  var sh = withSheet ? parkSheet_() : parkSheet_();
  var rows = parkRows_(sh);
  var current = { status: 'cleared', floor: '', zone: '', memo: '', car: '', savedAt: '' };
  var curMs = -1;
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (r.ms >= curMs) {
      curMs = r.ms;
      current = { status: r.status, floor: r.floor, zone: r.zone, memo: r.memo, car: r.car, savedAt: r.savedAt };
    }
  }
  var parked = [];
  for (var k = rows.length - 1; k >= 0; k--) {
    var p = rows[k];
    if (p.status !== 'parked' || !p.floor) continue;
    var dup = false;
    for (var h = 0; h < parked.length; h++) {
      if (parked[h].floor === p.floor && parked[h].zone === p.zone && parked[h].memo === p.memo && parked[h].car === p.car) { dup = true; break; }
    }
    if (dup) continue;
    parked.push({ floor: p.floor, zone: p.zone, memo: p.memo, car: p.car, savedAt: p.savedAt });
    if (parked.length >= PARK_HISTORY) break;
  }
  return { ok: true, current: current, history: parked };
}

function parkWrite_(body) {
  var sh = parkSheet_();
  var action = String(body.action || 'save').trim().toLowerCase();
  var car = String(body.car || '9885').trim() || '9885';
  var savedAt = isoSeoul_(body.savedAt || '') || nowIsoSeoul_();
  var floor = String(body.floor || '').trim();
  var zone = String(body.zone || '').trim();
  var memo = String(body.memo || '').trim();

  if (action !== 'clear' && !floor) {
    return { ok: false, error: 'no floor' };
  }

  var n = sh.getLastRow();
  var last = n > 1 ? sh.getRange(n, 1, 1, PARK_NCOL).getValues()[0] : null;
  var next = action === 'clear'
    ? ['cleared', '', '', '', car, savedAt]
    : ['parked', floor, zone, memo, car, savedAt];

  var sameAsLast = last &&
    String(last[0] || '').trim().toLowerCase() === next[0] &&
    String(last[1] || '').trim() === next[1] &&
    String(last[2] || '').trim() === next[2] &&
    String(last[3] || '').trim() === next[3] &&
    String(last[4] || '').trim() === next[4];

  if (sameAsLast) {
    sh.getRange(n, 6).setValue(savedAt);
  } else if (n === 0) {
    sh.getRange(1, 1, 1, PARK_NCOL).setValues([PARK_HEADER]);
    sh.getRange(2, 1, 1, PARK_NCOL).setValues([next]);
  } else {
    sh.getRange(n + 1, 1, 1, PARK_NCOL).setValues([next]);
  }

  parkTrim_(sh);
  SpreadsheetApp.flush();

  var res = parkRead_(false);
  res.action = action;
  return res;
}

function parkTrim_(sh) {
  var n = sh.getLastRow();
  if (n <= PARK_TRIM_AT) return;
  var drop = n - 1 - PARK_KEEP_ROWS;
  if (drop >= 1) sh.deleteRows(2, drop);
}

/* ---------- 공통 ---------- */

function now_() {
  return Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
}

function nowIsoSeoul_() {
  return Utilities.formatDate(new Date(), 'Asia/Seoul', "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function isoSeoul_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) return Utilities.formatDate(v, 'Asia/Seoul', "yyyy-MM-dd'T'HH:mm:ssXXX");
  var s = String(v).trim();
  if (!s) return '';
  var d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return Utilities.formatDate(d, 'Asia/Seoul', "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function timeMs_(s) {
  if (!s) return 0;
  var d = new Date(s);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
