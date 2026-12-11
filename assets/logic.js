(function (root) {
  "use strict";

  var MONTH_NAMES = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
  var DOW_NAMES = ["SUN","MON","TUE","WED","THU","FRI","SAT"];
  var DOW_FULL = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  var MONTH_FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];

  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  function parseField(raw, min, max, names) {
    var text = String(raw).trim().toUpperCase();
    if (text === "") throw new Error("Empty field");
    var isWildcard = text === "*" || text === "?";
    var values = {};
    var parts = text.split(",");
    for (var p = 0; p < parts.length; p++) {
      var part = parts[p].trim();
      if (part === "") throw new Error("Empty list item in \"" + raw + "\"");
      var step = 1;
      var rangePart = part;
      var slash = part.indexOf("/");
      if (slash !== -1) {
        rangePart = part.slice(0, slash);
        var stepStr = part.slice(slash + 1);
        if (!/^\d+$/.test(stepStr)) throw new Error("Bad step in \"" + part + "\"");
        step = parseInt(stepStr, 10);
        if (step < 1) throw new Error("Step must be >= 1 in \"" + part + "\"");
      }
      var lo, hi;
      if (rangePart === "*" || rangePart === "?") {
        lo = min; hi = max;
      } else if (rangePart.indexOf("-") !== -1) {
        var bits = rangePart.split("-");
        if (bits.length !== 2) throw new Error("Bad range in \"" + part + "\"");
        lo = toValue(bits[0], names, min, max, part);
        hi = toValue(bits[1], names, min, max, part);
        if (lo > hi) throw new Error("Range start > end in \"" + part + "\"");
      } else {
        lo = toValue(rangePart, names, min, max, part);
        hi = lo;
      }
      for (var v = lo; v <= hi; v += step) values[v] = true;
    }
    var list = Object.keys(values).map(Number).sort(function (a, b) { return a - b; });
    if (list.length === 0) throw new Error("No values in \"" + raw + "\"");
    return { values: list, wildcard: isWildcard, raw: String(raw).trim() };
  }

  function toValue(token, names, min, max, context) {
    var t = token.trim().toUpperCase();
    if (names && names.indexOf(t) !== -1) return names.indexOf(t) + (names === MONTH_NAMES ? 1 : 0);
    if (!/^\d+$/.test(t)) throw new Error("Bad value \"" + token + "\" in \"" + context + "\"");
    var n = parseInt(t, 10);
    if (n < min || n > max) throw new Error("Value " + n + " out of range " + min + "-" + max + " in \"" + context + "\"");
    return n;
  }

  function parseCron(expr) {
    if (typeof expr !== "string") throw new Error("Expression must be a string");
    var trimmed = expr.trim();
    if (trimmed === "") throw new Error("Expression is empty");
    var fields = trimmed.split(/\s+/);
    if (fields.length !== 5) throw new Error("Expected 5 fields, got " + fields.length);
    var minute = parseField(fields[0], 0, 59, null);
    var hour = parseField(fields[1], 0, 23, null);
    var dom = parseField(fields[2], 1, 31, null);
    var month = parseField(fields[3], 1, 12, MONTH_NAMES);
    var dow = parseField(fields[4], 0, 6, DOW_NAMES);
    return { minute: minute, hour: hour, dom: dom, month: month, dow: dow, raw: trimmed };
  }

  function listPhrase(list, singular, plural) {
    if (list.length === 1) return singular + " " + list[0];
    return plural + " " + list.join(", ");
  }

  function describeField(field, unit, names) {
    var raw = field.raw;
    if (field.wildcard) return "every " + unit;
    if (raw.indexOf("/") !== -1) {
      var step = raw.split("/")[1];
      return "every " + step + " " + unit + (step === "1" ? "" : "s");
    }
    if (raw.indexOf("-") !== -1 && raw.indexOf(",") === -1) {
      var bits = raw.split("-");
      return "every " + unit + " from " + bits[0] + " to " + bits[1];
    }
    if (names) {
      return "on " + field.values.map(function (v) { return names[v]; }).join(", ");
    }
    return "at " + unit + " " + field.values.join(", ");
  }

  function describeCron(parsed) {
    var parts = [];
    var minDesc = describeField(parsed.minute, "minute", null);
    var hourDesc = describeField(parsed.hour, "hour", null);
    if (parsed.minute.wildcard && parsed.hour.wildcard) {
      parts.push("Every minute");
    } else if (parsed.minute.wildcard) {
      parts.push("Every minute during " + hourDesc);
    } else if (parsed.hour.wildcard) {
      parts.push("Every hour at " + minDesc.replace(/^at minute /, "minute "));
    } else {
      parts.push("At " + minDesc.replace(/^at minute /, "minute ") + " past " + hourDesc.replace(/^at hour /, "hour "));
    }
    if (!parsed.dom.wildcard) parts.push(describeField(parsed.dom, "day", null).replace(/^at day /, "on day "));
    if (!parsed.month.wildcard) parts.push(describeField(parsed.month, "month", MONTH_FULL).replace(/^on /, "in "));
    if (!parsed.dow.wildcard) {
      var days = parsed.dow.values.map(function (v) { return DOW_FULL[v]; }).join(", ");
      parts.push("on " + days);
    }
    return parts.join(", ") + ".";
  }

  function detectWarnings(parsed) {
    var warnings = [];
    if (!parsed.dom.wildcard && !parsed.dow.wildcard) {
      warnings.push("Both day-of-month and day-of-week are restricted. Standard cron fires when EITHER matches, which is often not what people expect.");
    }
    if (!parsed.dom.wildcard) {
      var impossible = parsed.dom.values.filter(function (d) { return d > 29; });
      if (impossible.length && parsed.month.values.length < 12) {
        var months = parsed.month.values;
        var bad = impossible.filter(function (d) {
          return months.every(function (m) { return d > daysInMonth(m, 2001); });
        });
        if (bad.length) warnings.push("Day " + bad.join(", ") + " never occurs in the selected month(s).");
      }
    }
    return warnings;
  }

  function daysInMonth(month, year) {
    return new Date(year, month, 0).getDate();
  }

  function matches(parsed, date) {
    if (parsed.minute.values.indexOf(date.getMinutes()) === -1) return false;
    if (parsed.hour.values.indexOf(date.getHours()) === -1) return false;
    if (parsed.month.values.indexOf(date.getMonth() + 1) === -1) return false;
    var domMatch = parsed.dom.values.indexOf(date.getDate()) !== -1;
    var dowMatch = parsed.dow.values.indexOf(date.getDay()) !== -1;
    if (parsed.dom.wildcard && parsed.dow.wildcard) return true;
    if (parsed.dom.wildcard) return dowMatch;
    if (parsed.dow.wildcard) return domMatch;
    return domMatch || dowMatch;
  }

  function nextRuns(parsed, fromDate, count, horizonMinutes) {
    var results = [];
    var cursor = new Date(fromDate.getTime());
    cursor.setSeconds(0, 0);
    cursor.setMinutes(cursor.getMinutes() + 1);
    var limit = horizonMinutes || 60 * 24 * 366;
    for (var i = 0; i < limit && results.length < count; i++) {
      if (matches(parsed, cursor)) results.push(new Date(cursor.getTime()));
      cursor.setMinutes(cursor.getMinutes() + 1);
    }
    return results;
  }

  function heatmapCounts(parsed, fromDate, days) {
    var counts = [];
    var start = new Date(fromDate.getTime());
    start.setHours(0, 0, 0, 0);
    for (var d = 0; d < days; d++) {
      var dayStart = new Date(start.getTime());
      dayStart.setDate(dayStart.getDate() + d);
      var c = 0;
      for (var h = 0; h < 24; h++) {
        for (var m = 0; m < 60; m++) {
          var probe = new Date(dayStart.getTime());
          probe.setHours(h, m, 0, 0);
          if (matches(parsed, probe)) c++;
        }
      }
      counts.push({ date: dayStart, count: c });
    }
    return counts;
  }

  function buildExpression(opts) {
    var every = opts.every || "day";
    var minute = typeof opts.minute === "number" ? opts.minute : 0;
    var hour = typeof opts.hour === "number" ? opts.hour : 0;
    var dow = opts.dow || "*";
    var dom = opts.dom || "*";
    if (every === "minute") return "* * * * *";
    if (every === "hour") return minute + " * * * *";
    if (every === "day") return minute + " " + hour + " * * *";
    if (every === "week") return minute + " " + hour + " * * " + (dow === "*" ? "1" : dow);
    if (every === "month") return minute + " " + hour + " " + (dom === "*" ? "1" : dom) + " * *";
    throw new Error("Unknown schedule type: " + every);
  }

  var api = {
    parseCron: parseCron,
    describeCron: describeCron,
    detectWarnings: detectWarnings,
    nextRuns: nextRuns,
    heatmapCounts: heatmapCounts,
    buildExpression: buildExpression,
    matches: matches,
    daysInMonth: daysInMonth
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.CronLogic = api;
})(typeof window !== "undefined" ? window : this);
