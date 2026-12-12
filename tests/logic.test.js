// Node assert suite for assets/logic.js
'use strict';
var assert = require('assert');
var L = require('../assets/logic.js');

var checks = 0;
function check(name, fn) {
  try {
    fn();
    checks++;
    console.log('ok - ' + name);
  } catch (e) {
    console.error('not ok - ' + name);
    console.error(e && e.stack ? e.stack : e);
    process.exit(1);
  }
}

check('parseExpression accepts a simple expression', function () {
  var p = L.parseExpression('0 9 * * 1-5');
  assert.strictEqual(p.ok, true);
  assert.deepStrictEqual(p.fields.minute.values, [0]);
  assert.deepStrictEqual(p.fields.hour.values, [9]);
  assert.deepStrictEqual(p.fields.dow.values, [1,2,3,4,5]);
});

check('parseExpression rejects wrong field count', function () {
  var p = L.parseExpression('0 9 * *');
  assert.strictEqual(p.ok, false);
  assert.ok(p.errors.length > 0);
});

check('parseExpression rejects out-of-range values', function () {
  var p = L.parseExpression('60 9 * * *');
  assert.strictEqual(p.ok, false);
});

check('parseField handles steps', function () {
  var f = L.parseField('*/15', L.FIELD_DEFS[0]);
  assert.deepStrictEqual(f.values, [0,15,30,45]);
});

check('parseField handles ranges with steps', function () {
  var f = L.parseField('1-10/3', L.FIELD_DEFS[0]);
  assert.deepStrictEqual(f.values, [1,4,7,10]);
});

check('parseField handles month names', function () {
  var f = L.parseField('jan-mar', L.FIELD_DEFS[3]);
  assert.deepStrictEqual(f.values, [1,2,3]);
});

check('parseField handles day names', function () {
  var f = L.parseField('mon-fri', L.FIELD_DEFS[4]);
  assert.deepStrictEqual(f.values, [1,2,3,4,5]);
});

check('detectWarnings flags Feb 30', function () {
  var p = L.parseExpression('0 0 30 2 *');
  assert.strictEqual(p.ok, true);
  var hasImpossible = p.warnings.some(function (w) { return /Impossible/.test(w.text); });
  assert.ok(hasImpossible, 'expected impossible-date warning');
});

check('detectWarnings flags DOM+DOW OR trap', function () {
  var p = L.parseExpression('0 0 1 * 1');
  assert.strictEqual(p.ok, true);
  var hasOr = p.warnings.some(function (w) { return /ORs them/.test(w.text); });
  assert.ok(hasOr, 'expected OR-trap warning');
});

check('describeExpression produces a sentence', function () {
  var p = L.parseExpression('0 9 * * 1-5');
  var s = L.describeExpression(p);
  assert.ok(/09:00/.test(s), 'expected 09:00 in: ' + s);
  assert.ok(/Monday/.test(s), 'expected Monday in: ' + s);
});

check('nextFireTimes basic daily', function () {
  var p = L.parseExpression('0 12 * * *');
  var start = new Date(2024, 0, 1, 0, 0, 0);
  var times = L.nextFireTimes(p, start, 3);
  assert.strictEqual(times.length, 3);
  assert.strictEqual(times[0].getHours(), 12);
  assert.strictEqual(times[0].getMinutes(), 0);
  assert.strictEqual(times[0].getDate(), 1);
  assert.strictEqual(times[1].getDate(), 2);
  assert.strictEqual(times[2].getDate(), 3);
});

check('nextFireTimes respects OR semantics', function () {
  // "0 0 13 * 5" = midnight on the 13th OR on any Friday.
  // Start Jan 1 2024 (Monday). First fires: Fri Jan 5, Fri Jan 12, Sat Jan 13, Fri Jan 19, Fri Jan 26, ...
  var p = L.parseExpression('0 0 13 * 5');
  var start = new Date(2024, 0, 1, 0, 0, 0);
  var times = L.nextFireTimes(p, start, 6);
  assert.strictEqual(times.length, 6);
  // Jan 5 2024 is a Friday
  assert.strictEqual(times[0].getDate(), 5);
  assert.strictEqual(times[0].getDay(), 5);
  // Jan 12 Friday
  assert.strictEqual(times[1].getDate(), 12);
  assert.strictEqual(times[1].getDay(), 5);
  // Jan 13 Saturday (DOM match)
  assert.strictEqual(times[2].getDate(), 13);
  assert.strictEqual(times[2].getDay(), 6);
  // Jan 19 Friday
  assert.strictEqual(times[3].getDate(), 19);
  assert.strictEqual(times[3].getDay(), 5);
  // Jan 26 Friday
  assert.strictEqual(times[4].getDate(), 26);
  assert.strictEqual(times[4].getDay(), 5);
  // Feb 2 Friday
  assert.strictEqual(times[5].getDate(), 2);
  assert.strictEqual(times[5].getMonth(), 1);
});

check('nextFireTimes respects AND semantics when only DOM set', function () {
  var p = L.parseExpression('0 0 13 * *');
  var start = new Date(2024, 0, 1, 0, 0, 0);
  var times = L.nextFireTimes(p, start, 2);
  assert.strictEqual(times[0].getDate(), 13);
  assert.strictEqual(times[1].getMonth(), 1);
  assert.strictEqual(times[1].getDate(), 13);
});

check('nextFireTimes skips impossible Feb 30', function () {
  var p = L.parseExpression('0 0 30 2 *');
  var start = new Date(2024, 0, 1, 0, 0, 0);
  var times = L.nextFireTimes(p, start, 1);
  assert.strictEqual(times.length, 0);
});

check('nextFireTimes handles step minutes', function () {
  var p = L.parseExpression('*/30 * * * *');
  var start = new Date(2024, 0, 1, 0, 0, 0);
  var times = L.nextFireTimes(p, start, 4);
  assert.strictEqual(times[0].getMinutes(), 30);
  assert.strictEqual(times[1].getMinutes(), 0);
  assert.strictEqual(times[1].getHours(), 1);
});

console.log('ok - ' + checks + ' checks passed');
