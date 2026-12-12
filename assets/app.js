/* UI wiring. No arithmetic here — all math lives in logic.js. */
(function () {
  'use strict';
  var L = window.CronLogic;

  var exprEl = document.getElementById('expr');
  var btn = document.getElementById('explain');
  var errEl = document.getElementById('error');
  var sentenceEl = document.getElementById('sentence');
  var warningsEl = document.getElementById('warnings');
  var fieldsEl = document.getElementById('fields');
  var timesEl = document.getElementById('times');
  var tzEl = document.getElementById('tz');

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtLocal(d) {
    var days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return days[d.getDay()] + ' ' + months[d.getMonth()] + ' ' + pad(d.getDate()) + ' ' +
      d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function fmtUTC(d) {
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) +
      ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + 'Z';
  }

  function render() {
    var expr = exprEl.value;
    var parsed = L.parseExpression(expr);

    // Reset
    errEl.hidden = true;
    errEl.textContent = '';
    sentenceEl.textContent = '\u00a0';
    warningsEl.innerHTML = '';
    fieldsEl.innerHTML = '';
    timesEl.innerHTML = '';

    if (!parsed.ok) {
      errEl.hidden = false;
      errEl.textContent = 'Cannot parse: ' + parsed.errors.join(' ');
      return;
    }

    sentenceEl.textContent = L.describeExpression(parsed);

    // Warnings
    if (parsed.warnings.length === 0) {
      var li = document.createElement('li');
      li.className = 'none';
      li.textContent = 'No common mistakes detected.';
      warningsEl.appendChild(li);
    } else {
      parsed.warnings.forEach(function (w) {
        var li = document.createElement('li');
        li.className = w.level;
        li.textContent = w.text;
        warningsEl.appendChild(li);
      });
    }

    // Field breakdown
    L.FIELD_DEFS.forEach(function (def) {
      var f = parsed.fields[def.key];
      var tr = document.createElement('tr');
      var td1 = document.createElement('td'); td1.textContent = def.label;
      var td2 = document.createElement('td'); td2.className = 'mono'; td2.textContent = f.raw;
      var td3 = document.createElement('td'); td3.textContent = L.describeField(def, f);
      tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3);
      fieldsEl.appendChild(tr);
    });

    // Next 20 fire times
    var now = new Date();
    var times = L.nextFireTimes(parsed, now, 20);
    tzEl.textContent = '(' + (Intl.DateTimeFormat().resolvedOptions().timeZone || 'local') + ')';
    if (times.length === 0) {
      var tr0 = document.createElement('tr');
      var td = document.createElement('td'); td.colSpan = 3; td.textContent = 'No fire times found in the next 5 years.';
      tr0.appendChild(td); timesEl.appendChild(tr0);
    } else {
      times.forEach(function (d, i) {
        var tr = document.createElement('tr');
        var c1 = document.createElement('td'); c1.textContent = String(i + 1);
        var c2 = document.createElement('td'); c2.className = 'mono'; c2.textContent = fmtLocal(d);
        var c3 = document.createElement('td'); c3.className = 'mono'; c3.textContent = fmtUTC(d);
        tr.appendChild(c1); tr.appendChild(c2); tr.appendChild(c3);
        timesEl.appendChild(tr);
      });
    }
  }

  btn.addEventListener('click', render);
  exprEl.addEventListener('keydown', function (e) { if (e.key === 'Enter') render(); });
  render();
})();
