(function () {
  "use strict";

  var L = window.CronLogic;
  var $ = function (id) { return document.getElementById(id); };

  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  function fmtLocal(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function fmtUTC(d) {
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()) +
      " " + pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + " UTC";
  }

  function showError(msg) {
    var box = $("error-box");
    box.textContent = msg;
    box.hidden = false;
  }

  function clearError() {
    $("error-box").hidden = true;
  }

  function renderWarnings(list) {
    var box = $("warnings");
    if (!list.length) { box.hidden = true; box.innerHTML = ""; return; }
    var html = "<strong>Heads up</strong><ul>";
    for (var i = 0; i < list.length; i++) html += "<li>" + escapeHtml(list[i]) + "</li>";
    html += "</ul>";
    box.innerHTML = html;
    box.hidden = false;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function renderRuns(runs) {
    var body = $("runs-body");
    body.innerHTML = "";
    if (!runs.length) { $("runs-empty").hidden = false; return; }
    $("runs-empty").hidden = true;
    for (var i = 0; i < runs.length; i++) {
      var tr = document.createElement("tr");
      var td1 = document.createElement("td"); td1.textContent = String(i + 1);
      var td2 = document.createElement("td"); td2.textContent = fmtLocal(runs[i]);
      var td3 = document.createElement("td"); td3.textContent = fmtUTC(runs[i]);
      tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3);
      body.appendChild(tr);
    }
  }

  function renderHeatmap(cells) {
    var host = $("heatmap");
    host.innerHTML = "";
    var max = 0;
    for (var i = 0; i < cells.length; i++) if (cells[i].count > max) max = cells[i].count;
    for (var j = 0; j < cells.length; j++) {
      var c = cells[j];
      var level = 0;
      if (max > 0 && c.count > 0) level = Math.min(4, Math.ceil((c.count / max) * 4));
      var div = document.createElement("div");
      div.className = "cell s" + level;
      div.title = c.date.toDateString() + " — " + c.count + " run(s)";
      div.textContent = c.date.getDate();
      host.appendChild(div);
    }
  }

  function explain() {
    clearError();
    var expr = $("cron-input").value;
    var parsed;
    try {
      parsed = L.parseCron(expr);
    } catch (e) {
      $("sentence").textContent = "";
      renderWarnings([]);
      renderRuns([]);
      renderHeatmap([]);
      showError(e.message);
      return;
    }
    $("sentence").textContent = L.describeCron(parsed);
    renderWarnings(L.detectWarnings(parsed));
    var now = new Date();
    var runs = L.nextRuns(parsed, now, 10, 60 * 24 * 366);
    renderRuns(runs);
    renderHeatmap(L.heatmapCounts(parsed, now, 28));
  }

  function fillSelects() {
    var minuteSel = $("rev-minute");
    for (var m = 0; m < 60; m++) {
      var o = document.createElement("option");
      o.value = String(m); o.textContent = pad(m);
      minuteSel.appendChild(o);
    }
    var hourSel = $("rev-hour");
    for (var h = 0; h < 24; h++) {
      var oh = document.createElement("option");
      oh.value = String(h); oh.textContent = pad(h);
      hourSel.appendChild(oh);
    }
    var domSel = $("rev-dom");
    var any = document.createElement("option");
    any.value = "*"; any.textContent = "any day";
    domSel.appendChild(any);
    for (var d = 1; d <= 31; d++) {
      var od = document.createElement("option");
      od.value = String(d); od.textContent = String(d);
      domSel.appendChild(od);
    }
  }

  function reverse() {
    var expr = L.buildExpression({
      every: $("rev-every").value,
      minute: parseInt($("rev-minute").value, 10),
      hour: parseInt($("rev-hour").value, 10),
      dow: $("rev-dow").value,
      dom: $("rev-dom").value
    });
    $("reverse-out").textContent = expr;
    $("cron-input").value = expr;
    explain();
  }

  function init() {
    fillSelects();
    $("tz-label").textContent = "(" + (Intl.DateTimeFormat().resolvedOptions().timeZone || "local") + ")";
    $("explain-btn").addEventListener("click", explain);
    $("reverse-btn").addEventListener("click", reverse);
    $("cron-input").addEventListener("keydown", function (e) {
      if (e.key === "Enter") explain();
    });
    explain();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
