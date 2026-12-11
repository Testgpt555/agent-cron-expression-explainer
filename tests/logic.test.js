"use strict";

var assert = require("assert");
var L = require("../assets/logic.js");

var checks = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  checks++;
}
function eq(a, b, msg) {
  assert.strictEqual(a, b, msg);
  checks++;
}

// parseCron basics
var p = L.parseCron("*/15 9-17 * * 1-5");
eq(p.minute.values.join(","), "0,15,30,45", "minute step values");
eq(p.hour.values.join(","), "9,10,11,12,13,14,15,16,17", "hour range values");
eq(p.dow.values.join(","), "1,2,3,4,5", "dow range values");
ok(p.dom.wildcard, "dom wildcard");
ok(!p.dow.wildcard, "dow not wildcard");

// names
var pn = L.parseCron("0 0 1 JAN MON");
eq(pn.month.values.join(","), "1", "JAN maps to 1");
eq(pn.dow.values.join(","), "1", "MON maps to 1");

// errors
function throws(fn, msg) {
  var threw = false;
  try { fn(); } catch (e) { threw = true; }
  ok(threw, msg);
}
throws(function () { L.parseCron(""); }, "empty throws");
throws(function () { L.parseCron("* * * *"); }, "4 fields throws");
throws(function () { L.parseCron("60 * * * *"); }, "minute 60 throws");
throws(function () { L.parseCron("* 24 * * *"); }, "hour 24 throws");
throws(function () { L.parseCron("* * 0 * *"); }, "dom 0 throws");
throws(function () { L.parseCron("* * * 13 *"); }, "month 13 throws");
throws(function () { L.parseCron("* * * * 7"); }, "dow 7 throws");

// describeCron
var d1 = L.describeCron(L.parseCron("* * * * *"));
ok(/every minute/i.test(d1), "every minute description");
var d2 = L.describeCron(L.parseCron("0 12 * * *"));
ok(/12/.test(d2), "noon description mentions 12");

// warnings
var w1 = L.detectWarnings(L.parseCron("0 0 1 * 1"));
ok(w1.length >= 1, "dom+dow warning");
var w2 = L.detectWarnings(L.parseCron("0 0 31 2 *"));
ok(w2.length >= 1, "impossible date warning");
var w3 = L.detectWarnings(L.parseCron("0 12 * * *"));
eq(w3.length, 0, "no warnings for simple daily");

// matches
var pm = L.parseCron("30 14 * * *");
var dt = new Date(2024, 0, 15, 14, 30, 0, 0);
ok(L.matches(pm, dt), "matches exact time");
var dt2 = new Date(2024, 0, 15, 14, 31, 0, 0);
ok(!L.matches(pm, dt2), "does not match wrong minute");

// nextRuns
var pn2 = L.parseCron("0 0 * * *");
var from = new Date(2024, 0, 1, 12, 0, 0, 0);
var runs = L.nextRuns(pn2, from, 3, 60 * 24 * 10);
eq(runs.length, 3, "three runs found");
eq(runs[0].getHours(), 0, "first run at midnight");
eq(runs[0].getDate(), 2, "first run next day");

// heatmapCounts
var ph = L.parseCron("0 * * * *");
var hm = L.heatmapCounts(ph, new Date(2024, 0, 1, 12, 0, 0, 0), 3);
eq(hm.length, 3, "three heatmap days");
eq(hm[0].count, 24, "hourly fires 24 times a day");

// buildExpression
eq(L.buildExpression({ every: "minute" }), "* * * * *", "minute expr");
eq(L.buildExpression({ every: "hour", minute: 5 }), "5 * * * *", "hour expr");
eq(L.buildExpression({ every: "day", minute: 30, hour: 9 }), "30 9 * * *", "day expr");
eq(L.buildExpression({ every: "week", minute: 0, hour: 8, dow: "1" }), "0 8 * * 1", "week expr");
eq(L.buildExpression({ every: "month", minute: 0, hour: 0, dom: "15" }), "0 0 15 * *", "month expr");

// daysInMonth
eq(L.daysInMonth(2, 2024), 29, "leap feb");
eq(L.daysInMonth(2, 2023), 28, "non-leap feb");
eq(L.daysInMonth(4, 2023), 30, "april 30");

console.log("ok - " + checks + " checks passed");
