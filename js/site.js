/* Kinshu Edtech — site behaviour (no jQuery) */
(function () {
  'use strict';
  var doc = document.documentElement;
  doc.classList.remove('no-js');
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var FAIL = 'Sorry, something went wrong. Please call or WhatsApp us on +91-859-572-3480.';

  /* year */
  $$('.kq-year').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  /* header: shadow, progress bar, back-to-top */
  var header = $('.header'), bar = $('.progress'), top = $('.to-top');
  function onScroll() {
    var y = window.scrollY, h = doc.scrollHeight - window.innerHeight;
    if (header) header.classList.toggle('scrolled', y > 10);
    if (bar) bar.style.width = (h > 0 ? (y / h) * 100 : 0) + '%';
    if (top) top.classList.toggle('show', y > 700);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  if (top) top.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });

  /* mobile nav + dropdowns */
  var burger = $('.burger');
  if (burger) burger.addEventListener('click', function () {
    var hdr = $('.header');
    if (hdr) document.documentElement.style.setProperty('--nav-top', Math.max(0, hdr.getBoundingClientRect().bottom) + 'px');
    var open = document.body.classList.toggle('nav-open');
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  $$('.nav button.dd').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var li = btn.parentNode, open = !li.classList.contains('open');
      $$('.nav li.open').forEach(function (o) { if (o !== li) { o.classList.remove('open'); $('button.dd', o).setAttribute('aria-expanded', 'false'); } });
      li.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });
  document.addEventListener('click', function () {
    $$('.nav li.open').forEach(function (o) { o.classList.remove('open'); $('button.dd', o).setAttribute('aria-expanded', 'false'); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      document.body.classList.remove('nav-open');
      if (burger) burger.setAttribute('aria-expanded', 'false');
      $$('.nav li.open').forEach(function (o) { o.classList.remove('open'); });
    }
  });
  $$('.nav a').forEach(function (a) { a.addEventListener('click', function () { document.body.classList.remove('nav-open'); }); });

  /* scroll reveal */
  var rv = $$('.rv');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    rv.forEach(function (el) { io.observe(el); });
  } else { rv.forEach(function (el) { el.classList.add('in'); }); }

  /* counters */
  var counters = $$('[data-count]');
  if (counters.length && 'IntersectionObserver' in window) {
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var co = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target, end = parseInt(el.getAttribute('data-count'), 10), suf = el.getAttribute('data-suffix') || '';
        co.unobserve(el);
        if (reduce) { el.textContent = end + suf; return; }
        var t0 = null;
        function step(t) {
          if (!t0) t0 = t;
          var p = Math.min((t - t0) / 1400, 1), v = Math.round(end * (1 - Math.pow(1 - p, 3)));
          el.textContent = v + suf;
          if (p < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
    }, { threshold: 0.5 });
    counters.forEach(function (el) { co.observe(el); });
  }

  /* rotating hero word */
  var rot = $('.rot');
  if (rot && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var words = (rot.getAttribute('data-words') || '').split('|'), i = 0;
    if (words.length > 1) setInterval(function () {
      i = (i + 1) % words.length;
      rot.classList.remove('swap'); void rot.offsetWidth;
      rot.textContent = words[i]; rot.classList.add('swap');
    }, 2600);
  }

  /* tabs */
  $$('[role="tablist"]').forEach(function (list) {
    var tabs = $$('[role="tab"]', list);
    function select(tab) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
    }
    tabs.forEach(function (t, idx) {
      t.addEventListener('click', function () { select(t); });
      t.addEventListener('keydown', function (e) {
        var n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!n) return;
        var nt = tabs[(idx + n + tabs.length) % tabs.length]; nt.focus(); select(nt);
      });
    });
  });

  /* AJAX submit to contact.php */
  function send(form, done) {
    var btn = $('[type=submit]', form);
    if (btn) btn.disabled = true;
    var xhr = new XMLHttpRequest();
    xhr.open('POST', form.getAttribute('action'));
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    xhr.onload = function () {
      var r; try { r = JSON.parse(xhr.responseText); } catch (e) { r = { ok: false }; }
      if (btn) btn.disabled = false; done(r);
    };
    xhr.onerror = function () { if (btn) btn.disabled = false; done({ ok: false }); };
    xhr.send(new FormData(form));
  }

  /* carry utm_source / utm_campaign from the URL (kept for the visit) into forms */
  (function () {
    var q = new URLSearchParams(window.location.search), keys = ['utm_source', 'utm_campaign'];
    keys.forEach(function (k) {
      var v = q.get(k);
      try { if (v) sessionStorage.setItem(k, v.slice(0, 60)); v = sessionStorage.getItem(k); } catch (e) {}
      if (v) $$('input[name="' + k + '"]').forEach(function (i) { i.value = v; });
    });
  })();

  /* landing page short form */
  $$('form.lp-form').forEach(function (form) {
    var msg = $('.wz-msg', form);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      msg.textContent = '';
      var bad = $$('input[required], select[required]', form).filter(function (i) { return !i.checkValidity(); })[0];
      if (bad) { msg.textContent = 'Please fill in: ' + ($('label[for="' + bad.id + '"]', form) || {}).textContent; bad.focus(); return; }
      var cv = $('input[type=file]', form), f = cv && cv.files && cv.files[0];
      if (f) {
        if (!/\.(pdf|docx?)$/i.test(f.name)) { msg.textContent = 'Please upload your resume as a PDF or Word file.'; return; }
        if (f.size > 4 * 1024 * 1024) { msg.textContent = 'Your resume is larger than 4 MB. Please upload a smaller file.'; return; }
      }
      send(form, function (r) {
        if (r.ok) window.location.href = 'thank-you.html';
        else msg.textContent = r.message || FAIL;
      });
    });
  });

  /* assessment wizard */
  $$('.wizard form').forEach(function (form) {
    var steps = $$('.wz-step', form), cur = 0;
    var fill = $('.wz-bar i', form.parentNode), back = $('.wz-back', form), next = $('.wz-next', form), submit = $('.wz-submit', form), msg = $('.wz-msg', form);
    var countEl = $('.wz-count', form.parentNode);
    function show(n) {
      cur = n;
      steps.forEach(function (s, k) { s.classList.toggle('on', k === n); });
      if (fill) fill.style.width = ((n + 1) / steps.length * 100) + '%';
      if (countEl) countEl.textContent = 'Step ' + (n + 1) + ' of ' + steps.length;
      back.hidden = n === 0;
      next.hidden = n === steps.length - 1;
      submit.hidden = n !== steps.length - 1;
      msg.textContent = '';
    }
    function valid(step) {
      var radios = $$('input[type=radio]', step);
      if (radios.length && !radios.some(function (r) { return r.checked; })) { msg.textContent = 'Please choose one option.'; return false; }
      var bad = $$('input, select, textarea', step).filter(function (f) { return f.type !== 'radio' && f.type !== 'file' && !f.checkValidity(); })[0];
      if (bad) { msg.textContent = bad.validationMessage || 'Please check this field.'; bad.focus(); return false; }
      var cv = $('input[type=file]', step);
      if (cv && !cv.disabled && cv.files && cv.files[0]) {
        var file = cv.files[0];
        if (!/\.(pdf|docx?)$/i.test(file.name)) { msg.textContent = 'Please upload your resume as a PDF or Word file.'; cv.focus(); return false; }
        if (file.size > 4 * 1024 * 1024) { msg.textContent = 'Your resume is larger than 4 MB. Please upload a smaller file.'; cv.focus(); return false; }
      }
      return true;
    }
    next.addEventListener('click', function () { if (valid(steps[cur])) { show(cur + 1); var f = $('input, select', steps[cur]); if (f && window.innerWidth > 700) f.focus({ preventScroll: true }); } });
    back.addEventListener('click', function () { show(cur - 1); });
    /* resume upload only for Work Visa */
    var cvBox = $('.wz-resume', form), cvIn = cvBox && $('input', cvBox);
    function syncCv() {
      if (!cvBox) return;
      var pick = $('input[name=interest]:checked', form), work = !!pick && pick.value === 'Work Visa';
      cvBox.hidden = !work; cvIn.disabled = !work;
      if (!work) cvIn.value = '';
    }
    $$('input[name=interest]', form).forEach(function (r) { r.addEventListener('change', syncCv); });
    syncCv();
    /* picking an option moves on automatically */
    $$('input[type=radio]', form).forEach(function (r) {
      r.addEventListener('change', function () { if (cur < steps.length - 1) setTimeout(function () { show(cur + 1); }, 260); });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!valid(steps[cur])) return;
      send(form, function (r) {
        if (r.ok) window.location.href = 'thank-you.html';
        else msg.textContent = r.message || FAIL;
      });
    });
    /* preselect via data attributes, e.g. on a country page */
    var pre = form.getAttribute('data-country');
    if (pre) { var opt = $('input[name=country][value="' + pre + '"]', form); if (opt) opt.checked = true; }
    show(0);
  });

  /* newsletter */
  $$('form.news-form').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      send(form, function (r) {
        var note = $('.kq-news-msg', form.parentNode);
        if (!note) { note = document.createElement('p'); note.className = 'kq-news-msg'; note.setAttribute('role', 'status'); form.parentNode.appendChild(note); }
        note.textContent = r.ok ? (r.message || 'Thank you for subscribing!') : (r.message || FAIL);
        if (r.ok) form.reset();
      });
    });
  });
})();
