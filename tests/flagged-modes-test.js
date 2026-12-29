// Flagged-modes test: heads-up and the push/fold trainer are hidden from
// the default UI behind feature flags, so nothing exercises them day to
// day. This boots the real app with all flags on and plays each mode end
// to end, so a regression can't rot behind a flag unnoticed. The custom-bot
// builder is enabled for everyone (v1.8.432), so a second default boot
// pins it visible with no flags in the URL.
'use strict';
var path = require('path');
var fs = require('fs');
var jsdom = require('jsdom');
var JSDOM = jsdom.JSDOM;
var dir = path.join(__dirname, '..');
var defaultFails = 0;
(function () {
  var ddom = new JSDOM(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'),
    { url: 'http://localhost/', pretendToBeVisual: true, runScripts: 'dangerously' });
  var dw = ddom.window, dd = dw.document;
  dw.scrollTo = function () {}; dw.confirm = function () { return true; };
  dw.HTMLCanvasElement.prototype.getContext = function () {
    return new Proxy({}, { get: function () { return function () {}; }, set: function () { return true; } });
  };
  ['cards', 'evaluator', 'equity', 'engine', 'bots', 'names', 'pushfold', 'stats', 'replay', 'room-server', 'netplay', 'ui', 'online', 'app']
    .forEach(function (f) { var s = dd.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, 'js', f + '.js'), 'utf8'); dd.head.appendChild(s); });
  dd.dispatchEvent(new dw.Event('DOMContentLoaded', { bubbles: true }));
  function dok(c, m) { console.log((c ? 'ok' : 'FAIL') + ': ' + m); if (!c) defaultFails++; }
  dok(dw.PS_FLAGS && dw.PS_FLAGS.customBots === true,
    'custom bots enabled by default, no URL flag needed (v1.8.432)');
  var dcbs = dd.getElementById('custom-bot-section');
  dok(dcbs && dcbs.style.display !== 'none',
    'custom bot builder visible on a default boot (v1.8.432)');
  dok(dd.body.textContent.indexOf('experimental') === -1 ||
      dd.body.textContent.indexOf('?flags=customBots') === -1,
    'no experimental/URL-only gating copy for the builder (v1.8.432)');
  ddom.window.close();
})();
var dom = new JSDOM(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'),
  { url: 'http://localhost/?flags=headsUpMode,pushFoldTrainer,customBots', pretendToBeVisual: true, runScripts: 'dangerously' });
var w = dom.window, d = w.document;
w.scrollTo = function () {}; w.confirm = function () { return true; };
w.HTMLCanvasElement.prototype.getContext = function () {
  return new Proxy({}, { get: function () { return function () {}; }, set: function () { return true; } });
};
var errors = [];
w.addEventListener('error', function (e) { errors.push(e.message || String(e.error)); });
['cards', 'evaluator', 'equity', 'engine', 'bots', 'names', 'pushfold', 'stats', 'replay', 'room-server', 'netplay', 'ui', 'online', 'app']
  .forEach(function (f) { var s = d.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, 'js', f + '.js'), 'utf8'); d.head.appendChild(s); });
d.dispatchEvent(new w.Event('DOMContentLoaded', { bubbles: true }));

var fails = 0;
function ok(c, m) { console.log((c ? 'ok' : 'FAIL') + ': ' + m); if (!c) fails++; }
function vis(id) { var el = d.getElementById(id); return !!(el && !el.hidden); }
function clickId(id) { var el = d.getElementById(id); if (el && !el.disabled && !el.hidden) { el.click(); return true; } return false; }
function handNo() { var hi = d.getElementById('hand-info'); var m = hi && hi.textContent.match(/Hand #(\d+)/); return m ? parseInt(m[1], 10) : 0; }
function modeCard(mode) {
  return Array.prototype.filter.call(d.querySelectorAll('.mode-card'), function (c) { return c.dataset.mode === mode; })[0];
}

var stage = 0, ticks = 0, pfRounds = 0, pfSaw = 0, huStart = 0;
setTimeout(function () {
  ok(w.PS_FLAGS.headsUpMode && w.PS_FLAGS.pushFoldTrainer && w.PS_FLAGS.customBots, 'all flags enabled via URL');
  var modes = Array.prototype.filter.call(d.querySelectorAll('.mode-card'), function (c) { return c.style.display !== 'none'; })
    .map(function (c) { return c.dataset.mode; });
  ok(modes.indexOf('hu') >= 0 && modes.indexOf('pushfold') >= 0, 'flagged mode cards visible (' + modes.join(',') + ')');
  ok(!modeCard('hu').hidden && !modeCard('pushfold').hidden, 'flagged mode cards are un-hidden, not just displayed (v1.8.234)');
  var cbs = d.getElementById('custom-bot-section');
  ok(cbs && cbs.style.display !== 'none', 'custom bot section visible');
  var pf = modeCard('pushfold');
  pf.click();
  ok(pf.classList.contains('selected'), 'push/fold card selectable');
  clickId('btn-start');
  ok(vis('screen-pf'), 'push/fold start shows the trainer screen');
  var sit = d.getElementById('pf-situation');
  ok(sit && sit.textContent.trim().length > 20, 'trainer renders a scenario');
  stage = 1;
}, 1200);

var iv = setInterval(function () {
  try {
    ticks++;
    if (stage === 1 && vis('screen-pf')) {
      var fb = d.getElementById('pf-feedback');
      if (fb && !fb.hidden) {
        pfSaw++;
        if (!/Correct|Off the mark/.test(fb.textContent)) ok(false, 'trainer feedback has a verdict');
        var sc = d.getElementById('pf-score');
        if (!/Score: \d+ \/ \d+/.test(sc.textContent)) ok(false, 'trainer score format (' + sc.textContent + ')');
        if (clickId('pf-next')) pfRounds++;
      } else {
        clickId(pfRounds % 2 ? 'pf-fold' : 'pf-shove');
      }
      if (pfRounds >= 5 && pfSaw >= 5) {
        ok(true, 'push/fold trainer played 5 rounds with feedback each round');
        w.UI.showScreen('setup');
        ok(vis('screen-setup'), 'back to setup screen');
        var hu = modeCard('hu');
        hu.click();
        ok(hu.classList.contains('selected'), 'heads-up card selectable');
        clickId('btn-start');
        ok(vis('screen-table'), 'heads-up start shows the table');
        huStart = handNo() || 1;
        stage = 2;
      }
    } else if (stage === 2) {
      clickId('btn-next-hand');
      var mr = d.getElementById('modal-root');
      if (mr && /felted/i.test(mr.textContent || '')) {
        var bs = mr.querySelectorAll('button');
        for (var i = 0; i < bs.length; i++) if (/rebuy/i.test(bs[i].textContent)) { bs[i].click(); break; }
      }
      var f = d.getElementById('btn-fold');
      if (f && !f.disabled && vis('screen-table')) clickId('btn-checkcall');
      if (handNo() > huStart) {
        ok(true, 'heads-up completed a full hand (reached hand #' + handNo() + ')');
        var nav = d.querySelector('.nav-btn[data-nav="archetypes"]');
        if (nav) nav.click();
        ok(vis('screen-archetypes'), 'archetypes screen opens');
        d.getElementById('cust-name').value = 'Flagtest Felix';
        d.getElementById('cust-emoji').value = 'X';
        ok(clickId('btn-add-custom'), 'custom bot add button works');
        var list = d.getElementById('custom-list');
        ok(list && /Flagtest Felix/.test(list.textContent), 'custom bot appears in the list');
        var del = list.querySelector('.adel');
        ok(!!del, 'custom bot has a delete button');
        del.click();
        ok(!/Flagtest Felix/.test(d.getElementById('custom-list').textContent), 'custom bot deletes cleanly');
        stage = 3;
      }
    }
    // Budget is 600 ticks (240s), not 300: the heads-up hand runs ~23s
    // locally but stage 2 once took >120s on CI (v1.8.181) with no stall
    // reproduced in 23 local runs — a slow-but-progressing hand must pass,
    // while a genuine stall still times out here.
    if (ticks > 600) { ok(false, 'timed out in stage ' + stage); stage = 3; }
    if (stage === 3) {
      clearInterval(iv);
      fails += defaultFails;
      console.log(fails === 0 ? 'FLAGGED MODES TEST PASSED' : 'FLAGGED MODES TEST: ' + fails + ' FAILURES');
      console.log('js errors: ' + (errors.length ? errors.slice(0, 5).join(' | ') : 'none'));
      process.exit(fails || errors.length ? 1 : 0);
    }
  } catch (e) { console.log('TEST ERR: ' + (e && e.stack || e)); clearInterval(iv); process.exit(1); }
}, 400);
