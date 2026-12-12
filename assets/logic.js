/* Cron expression logic. Pure functions, no DOM, no network. */
(function (root) {
  'use strict';

  var MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var DOW_NAMES = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

  var FIELD_DEFS = [
    { key: 'minute', label: 'Minute', min: 0, max: 59, names: null },
    { key: 'hour',   label: 'Hour',   min: 0, max: 23, names: null },
    { key: 'dom',    label: 'Day of month', min: 1, max: 31, names: null },
    { key: 'month',  label: 'Month',  min: 1, max: 12, names: MONTH_NAMES },
    { key: 'dow',    label: 'Day of week', min: 0, max: 6, names: DOW_NAMES }
  ];

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function parseNumber(token, def) {
    var t = token.trim();
    if (t === '') return null;
    if (def.names) {
      var lower = t.toLowerCase();
      for (var i = 0; i < def.names.length; i++) {
        if (def.names[i].toLowerCase() === lower) return i + (def.key === 'month' ? 1 : 0);
        if (def.names[i].toLowerCase().slice(0, 3) === lower) return i + (def.key === 'month' ? 1 : 0);
      }
    }
    if (!/^\d+$/.test(t)) return null;
    return parseInt(t, 10);
  }

  // Parse a single field into { values: sorted unique array, tokens: [{raw, kind, values}] }
  function parseField(raw, def) {
    var result = { raw: raw, values: [], tokens: [], errors: [] };
    if (raw === undefined || raw === null || raw.trim() === '') {
      result.errors.push('empty');
      return result;
    }
    var parts = raw.split(',');
    var set = {};
    for (var p = 0; p < parts.length; p++) {
      var part = parts[p].trim();
      if (part === '') { result.errors.push('empty token'); continue; }
      var tok = parseToken(part, def);
      if (tok.error) { result.errors.push(tok.error); continue; }
      result.tokens.push(tok);
      for (var v = 0; v < tok.values.length; v++) set[tok.values[v]] = true;
    }
    var vals = Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
    result.values = vals;
    return result;
  }

  function parseToken(part, def) {
    // Handle */step, a-b/step, a/step, *, a-b, a
    var step = 1;
    var base = part;
    var slash = part.indexOf('/');
    if (slash !== -1) {
      base = part.slice(0, slash);
      var stepStr = part.slice(slash + 1);
      if (!/^\d+$/.test(stepStr)) return { error: 'bad step in "' + part + '"' };
      step = parseInt(stepStr, 10);
      if (step < 1) return { error: 'step must be >= 1 in "' + part + '"' };
    }
    var lo, hi;
    if (base === '*') {
      lo = def.min; hi = def.max;
    } else if (base.indexOf('-') !== -1) {
      var bits = base.split('-');
      if (bits.length !== 2) return { error: 'bad range "' + part + '"' };
      lo = parseNumber(bits[0], def);
      hi = parseNumber(bits[1], def);
      if (lo === null || hi === null) return { error: 'bad range "' + part + '"' };
    } else {
      var single = parseNumber(base, def);
      if (single === null) return { error: 'bad value "' + part + '"' };
      lo = single;
      hi = slash !== -1 ? def.max : single;
    }
    if (lo < def.min || hi > def.max) {
      return { error: 'out of range in "' + part + '" (allowed ' + def.min + '-' + def.max + ')' };
    }
    if (lo > hi) return { error: 'reversed range "' + part + '"' };
    var values = [];
    for (var v = lo; v <= hi; v += step) values.push(v);
    var kind = slash !== -1 ? 'step' : (base === '*' ? 'any' : (base.indexOf('-') !== -1 ? 'range' : 'single'));
    return { raw: part, kind: kind, values: values, lo: lo, hi: hi, step: step };
  }

  function parseExpression(expr) {
    var out = { ok: false, fields: {}, errors: [], warnings: [] };
    if (typeof expr !== 'string') { out.errors.push('Expression must be a string.'); return out; }
    var trimmed = expr.trim();
    if (trimmed === '') { out.errors.push('Expression is empty.'); return out; }
    var parts = trimmed.split(/\s+/);
    if (parts.length !== 5) {
      out.errors.push('Expected 5 fields (minute hour day-of-month month day-of-week), got ' + parts.length + '.');
      return out;
    }
    for (var i = 0; i < 5; i++) {
      var def = FIELD_DEFS[i];
      var parsed = parseField(parts[i], def);
      out.fields[def.key] = parsed;
      for (var e = 0; e < parsed.errors.length; e++) {
        out.errors.push(def.label + ': ' + parsed.errors[e]);
      }
    }
    if (out.errors.length) return out;
    out.ok = true;
    out.warnings = detectWarnings(out.fields);
    return out;
  }

  function detectWarnings(fields) {
    var warnings = [];
    var dom = fields.dom.values;
    var month = fields.month.values;
    var dow = fields.dow.values;

    // Impossible dates: Feb 30/31, Apr 31, etc.
    var maxDays = { 1:31, 2:29, 3:31, 4:30, 5:31, 6:30, 7:31, 8:31, 9:30, 10:31, 11:30, 12:31 };
    var impossible = [];
    for (var mi = 0; mi < month.length; mi++) {
      var m = month[mi];
      for (var di = 0; di < dom.length; di++) {
        if (dom[di] > maxDays[m]) impossible.push(MONTH_NAMES[m-1] + ' ' + dom[di]);
      }
    }
    if (impossible.length) {
      warnings.push({ level: 'err', text: 'Impossible date(s): ' + impossible.slice(0, 6).join(', ') + (impossible.length > 6 ? '…' : '') + '. These days never occur, so those runs are silently skipped.' });
    }

    // OR trap: both DOM and DOW restricted
    var domRestricted = !(fields.dom.tokens.length === 1 && fields.dom.tokens[0].kind === 'any');
    var dowRestricted = !(fields.dow.tokens.length === 1 && fields.dow.tokens[0].kind === 'any');
    if (domRestricted && dowRestricted) {
      warnings.push({ level: 'warn', text: 'Day-of-month AND day-of-week are both restricted. Standard cron ORs them: the job runs when EITHER matches, not both. If you meant both, you need a wrapper script or a different scheduler.' });
    }

    // Feb 29 only
    if (month.length === 1 && month[0] === 2 && dom.length === 1 && dom[0] === 29) {
      warnings.push({ level: 'warn', text: 'February 29 only fires in leap years. In non-leap years the job is skipped entirely.' });
    }

    // Step on a single value like 5/10
    for (var k = 0; k < 5; k++) {
      var def = FIELD_DEFS[k];
      var f = fields[def.key];
      for (var t = 0; t < f.tokens.length; t++) {
        var tok = f.tokens[t];
        if (tok.kind === 'step' && tok.raw.indexOf('/') !== -1 && tok.raw.indexOf('-') === -1 && tok.raw.indexOf('*') === -1) {
          warnings.push({ level: 'warn', text: def.label + ' "' + tok.raw + '" means "start at ' + tok.lo + ', then every ' + tok.step + ' up to ' + def.max + '" — not "every ' + tok.step + ' starting from ' + tok.lo + '".' });
        }
      }
    }

    // DOW 7 vs 0
    if (fields.dow.values.indexOf(7) !== -1) {
      warnings.push({ level: 'warn', text: 'Day-of-week 7 is Sunday in some cron dialects but out of range in others. This tool treats 0-6 as Sun-Sat.' });
    }

    return warnings;
  }

  function describeField(def, parsed) {
    if (!parsed || parsed.values.length === 0) return 'nothing';
    var vals = parsed.values;
    var name = function (v) {
      if (def.key === 'month') return MONTH_NAMES[v-1];
      if (def.key === 'dow') return DOW_NAMES[v];
      return String(v);
    };
    if (parsed.tokens.length === 1) {
      var tok = parsed.tokens[0];
      if (tok.kind === 'any') return 'every ' + def.label.toLowerCase();
      if (tok.kind === 'single') return name(tok.values[0]);
      if (tok.kind === 'range') return name(tok.lo) + ' through ' + name(tok.hi);
      if (tok.kind === 'step') {
        if (tok.raw.indexOf('*') === 0) return 'every ' + tok.step + ' ' + def.label.toLowerCase() + 's';
        return name(tok.lo) + ' through ' + name(tok.hi) + ' every ' + tok.step;
      }
    }
    if (vals.length <= 8) return vals.map(name).join(', ');
    return vals.slice(0, 8).map(name).join(', ') + ', … (' + vals.length + ' values)';
  }

  function describeExpression(parsed) {
    if (!parsed.ok) return '';
    var f = parsed.fields;
    var minute = f.minute, hour = f.hour, dom = f.dom, month = f.month, dow = f.dow;

    var timePart;
    if (minute.tokens.length === 1 && minute.tokens[0].kind === 'any' &&
        hour.tokens.length === 1 && hour.tokens[0].kind === 'any') {
      timePart = 'Every minute';
    } else if (minute.tokens.length === 1 && minute.tokens[0].kind === 'step' && minute.tokens[0].raw.indexOf('*') === 0 &&
               hour.tokens.length === 1 && hour.tokens[0].kind === 'any') {
      timePart = 'Every ' + minute.tokens[0].step + ' minutes';
    } else if (minute.values.length === 1 && hour.values.length === 1) {
      timePart = 'At ' + pad(hour.values[0]) + ':' + pad(minute.values[0]);
    } else if (minute.values.length === 1 && hour.tokens.length === 1 && hour.tokens[0].kind === 'any') {
      timePart = 'At minute ' + minute.values[0] + ' of every hour';
    } else if (minute.tokens.length === 1 && minute.tokens[0].kind === 'any' && hour.values.length === 1) {
      timePart = 'Every minute during hour ' + hour.values[0];
    } else {
      timePart = 'At minute ' + describeField(FIELD_DEFS[0], minute) + ' of hour ' + describeField(FIELD_DEFS[1], hour);
    }

    var dayPart;
    var domAny = dom.tokens.length === 1 && dom.tokens[0].kind === 'any';
    var dowAny = dow.tokens.length === 1 && dow.tokens[0].kind === 'any';
    var monthAny = month.tokens.length === 1 && month.tokens[0].kind === 'any';
    if (domAny && dowAny) {
      dayPart = 'every day';
    } else if (domAny && !dowAny) {
      dayPart = 'on ' + describeField(FIELD_DEFS[4], dow);
    } else if (!domAny && dowAny) {
      dayPart = 'on day ' + describeField(FIELD_DEFS[2], dom) + ' of the month';
    } else {
      dayPart = 'on day ' + describeField(FIELD_DEFS[2], dom) + ' of the month OR on ' + describeField(FIELD_DEFS[4], dow) + ' (whichever matches) — cron ORs these';
    }

    var monthPart = monthAny ? '' : ' in ' + describeField(FIELD_DEFS[3], month);

    return timePart + ' ' + dayPart + monthPart + '.';
  }

  // Compute next N fire times from a start Date, in local time.
  // Cron semantics: minute/hour/dom/month/dow. DOM and DOW are ORed when both restricted.
  function nextFireTimes(parsed, startDate, count) {
    if (!parsed || !parsed.ok) return [];
    var f = parsed.fields;
    var minuteSet = toSet(f.minute.values);
    var hourSet = toSet(f.hour.values);
    var domSet = toSet(f.dom.values);
    var monthSet = toSet(f.month.values);
    var dowSet = toSet(f.dow.values);
    var domAny = f.dom.tokens.length === 1 && f.dom.tokens[0].kind === 'any';
    var dowAny = f.dow.tokens.length === 1 && f.dow.tokens[0].kind === 'any';

    var results = [];
    var d = new Date(startDate.getTime());
    d.setSeconds(0, 0);
    d.setMinutes(d.getMinutes() + 1);

    var guard = 0;
    var maxGuard = 60 * 24 * 366 * 5; // 5 years of minutes
    while (results.length < count && guard < maxGuard) {
      guard++;
      var mo = d.getMonth() + 1;
      var dom = d.getDate();
      var dow = d.getDay();
      var hh = d.getHours();
      var mm = d.getMinutes();

      if (!monthSet[mo]) { d.setDate(d.getDate() + 1); d.setHours(0, 0, 0, 0); continue; }

      var domMatch = domSet[dom];
      var dowMatch = dowSet[dow];
      var dayMatch;
      if (domAny && dowAny) dayMatch = true;
      else if (domAny) dayMatch = dowMatch;
      else if (dowAny) dayMatch = domMatch;
      else dayMatch = domMatch || dowMatch;

      if (!dayMatch) { d.setDate(d.getDate() + 1); d.setHours(0, 0, 0, 0); continue; }

      if (!hourSet[hh]) { d.setHours(hh + 1, 0, 0, 0); continue; }
      if (!minuteSet[mm]) { d.setMinutes(mm + 1, 0, 0); continue; }

      results.push(new Date(d.getTime()));
      d.setMinutes(d.getMinutes() + 1);
    }
    return results;
  }

  function toSet(arr) {
    var s = {};
    for (var i = 0; i < arr.length; i++) s[arr[i]] = true;
    return s;
  }

  var api = {
    FIELD_DEFS: FIELD_DEFS,
    MONTH_NAMES: MONTH_NAMES,
    DOW_NAMES: DOW_NAMES,
    parseField: parseField,
    parseExpression: parseExpression,
    describeField: describeField,
    describeExpression: describeExpression,
    nextFireTimes: nextFireTimes,
    detectWarnings: detectWarnings
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CronLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
