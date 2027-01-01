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
    var fit = function () {
      var cur = rot.textContent, max = 0;
      rot.style.minWidth = '0';
      words.forEach(function (w) { rot.textContent = w; max = Math.max(max, rot.getBoundingClientRect().width); });
      rot.textContent = cur; rot.style.minWidth = Math.ceil(max) + 'px';
    };
    fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    window.addEventListener('resize', fit);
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
    function fromHash() {
      var id = location.hash.slice(1), hit = null;
      tabs.forEach(function (t) { if (t.id === id || t.getAttribute('aria-controls') === id) hit = t; });
      if (hit) { select(hit); list.scrollIntoView({ block: 'start' }); }
    }
    fromHash();
    window.addEventListener('hashchange', fromHash);
    tabs.forEach(function (t, idx) {
      t.addEventListener('click', function () { select(t); });
      t.addEventListener('keydown', function (e) {
        var n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!n) return;
        var nt = tabs[(idx + n + tabs.length) % tabs.length]; nt.focus(); select(nt);
      });
    });
  });

  /* analytics: events for Google Tag Manager (dataLayer) */
  window.dataLayer = window.dataLayer || [];
  function track(form) {
    var t = (form.querySelector('[name=form_type]') || {}).value || '';
    var ev = t === 'newsletter' || form.classList.contains('news-form') ? 'newsletter_signup' : t === 'career' ? 'career_application' : 'generate_lead';
    var interest = (form.querySelector('[name=interest]:checked') || form.querySelector('[name=interest]:not([type=radio])') || {}).value || '';
    window.dataLayer.push({ event: ev, form_type: t || form.className || 'form', interest: interest, page_path: location.pathname });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
    var h = a.getAttribute('href');
    if (/wa\.me|whatsapp/i.test(h)) window.dataLayer.push({ event: 'whatsapp_click', link_url: h, page_path: location.pathname });
    else if (/^tel:/i.test(h)) window.dataLayer.push({ event: 'phone_click', page_path: location.pathname });
    else if (/^mailto:/i.test(h)) window.dataLayer.push({ event: 'email_click', page_path: location.pathname });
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
      if (r.ok) track(form);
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

  /* eligibility checker: indicative, rule-of-thumb result shown in the browser; the lead form sends answers + result to the CRM */
  (function () {
    var quiz = $('#ec'); if (!quiz) return;
    var box = $('#ec-result'), msg = $('.ec-msg', quiz), lead = $('.ec-lead');
    var val = function (n) { var r = $('input[name="' + n + '"]:checked', quiz); return r ? r.value : ''; };
    var label = function (n) { var r = $('input[name="' + n + '"]:checked', quiz); return r ? $('label[for="' + r.id + '"]', quiz).textContent : ''; };
    function syncGoal() {
      var g = val('goal');
      $$('[data-for]', quiz).forEach(function (f) { f.hidden = !!g && f.getAttribute('data-for') !== g; if (!g) f.hidden = f.getAttribute('data-for') !== 'study'; });
    }
    $$('input[name=goal]', quiz).forEach(function (r) { r.addEventListener('change', syncGoal); });
    var M = { lt55: 0, '55': 1, '65': 2, '75': 3 }, E = { none: 0, lt6: 1, '6': 2, '7': 3 };
    var STUDY = [
      { c: 'Germany', page: 'germany.html', min: 15, marks: 2, eng: 2, why: 'Little or no tuition at public universities. Needs good marks and a blocked account of EUR 11,904 a year.' },
      { c: 'Canada', page: 'canada.html', min: 25, marks: 1, eng: 2, why: 'Colleges accept a wide range of marks. Show first-year fees plus CAD 23,448 for living costs.' },
      { c: 'UK', page: 'uk.html', min: 25, marks: 1, eng: 2, why: 'One-year Master\'s keeps the total cost down. Many universities accept 55% and above.' },
      { c: 'Australia', page: 'australia.html', min: 40, marks: 1, eng: 2, why: 'Strong post-study work options, but one of the higher budgets: AUD 29,710 living funds plus fees.' },
      { c: 'USA', page: 'usa.html', min: 40, marks: 2, eng: 2, why: 'Huge choice of universities and STEM careers. Usually the highest total cost.' }
    ];
    var WORK = [
      { c: 'Germany', page: 'work-visa.html#tab-eu', need: function (q, x) { return (q !== '12' ? 1 : 0) + (x >= 1 ? 1 : 0); }, why: 'Opportunity Card (job seeker), skilled worker visa or EU Blue Card. Degree or vocational training plus experience; German helps.' },
      { c: 'Canada', page: 'work-visa.html#tab-ca', need: function (q, x, e) { return (q === 'ug' || q === 'pg' ? 1 : 0) + (x >= 1 && e >= 3 ? 1 : 0); }, why: 'Express Entry rewards a degree, skilled experience and high English scores. Many work permits need a job offer.' },
      { c: 'UK', page: 'work-visa.html#tab-uk', offer: true, need: function (q, x) { return (x >= 1 ? 1 : 0) + (q !== '12' ? 1 : 0); }, why: 'Skilled Worker visa needs a job offer from a licensed sponsor. Health and care roles are in demand.' },
      { c: 'Australia', page: 'work-visa.html#tab-au', need: function (q, x, e) { return (x >= 3 ? 1 : 0) + (e >= 2 ? 1 : 0); }, why: 'Skilled visas need a positive skills assessment and points; employer-sponsored visas need a job offer.' }
    ];
    var EXP = { '0': 0, '1': 1, '3': 3, '5': 5 };
    var lastSummary = '', lastTop = '';
    quiz.addEventListener('submit', function (e) {
      e.preventDefault(); msg.textContent = '';
      var goal = val('goal');
      var need = ['goal', 'qual', 'marks', 'eng', goal === 'work' ? 'exp' : 'budget'];
      for (var i = 0; i < need.length; i++) if (!val(need[i])) { msg.textContent = 'Please answer every question.'; return; }
      var m = M[val('marks')], en = E[val('eng')], out = [];
      if (goal === 'study') {
        var bud = +val('budget');
        STUDY.forEach(function (s) {
          var score = 0, notes = [];
          if (bud >= s.min) score += 2; else if (bud >= s.min - 10) { score += 1; notes.push('budget is tight'); } else notes.push('budget is below the usual cost');
          if (m >= s.marks) score += 1; else notes.push('higher marks usually needed');
          if (en >= s.eng) score += 1; else if (en === 0) notes.push('English test still to take'); else notes.push('a higher English score helps');
          out.push({ c: s.c, page: s.page, score: score, why: s.why, notes: notes });
        });
      } else {
        var x = EXP[val('exp')];
        WORK.forEach(function (w) {
          var score = w.need(val('qual'), x, en) * 2, notes = [];
          if (en < 2 || w.offer) score = Math.min(score, 3); // no English score yet, or a job offer is required: never more than "Possible"
          if (en < 2) notes.push('a higher English score helps');
          if (x < 1) notes.push('more work experience helps');
          out.push({ c: w.c, page: w.page, score: score, why: w.why, notes: notes });
        });
      }
      out.sort(function (a, b) { return b.score - a.score; });
      var level = function (s) { return s >= 4 ? ['good', 'Strong fit'] : s >= 2 ? ['ok', 'Possible'] : ['hard', 'Hard right now']; };
      $('.ec-cards', box).innerHTML = out.map(function (o) {
        var l = level(o.score), extra = o.notes.length ? ' Watch out: ' + o.notes.join(', ') + '.' : '';
        return '<div class="ec-card"><span class="ec-badge ' + l[0] + '">' + l[1] + '</span><h3>' + o.c + '</h3><p>' + o.why + extra + '</p><a href="' + o.page + '">Learn more about ' + o.c + ' →</a></div>';
      }).join('');
      var best = out.filter(function (o) { return o.score >= 4; }).map(function (o) { return o.c; });
      $('.ec-sub', box).textContent = best.length ? 'Your profile looks like a strong fit for ' + best.join(', ') + '.' : 'Some options are possible. A counsellor can show you how to improve your chances.';
      lastTop = out[0].c;
      lastSummary = 'Eligibility checker (' + (goal === 'study' ? 'study' : 'work') + '): ' +
        [label('qual'), 'marks ' + label('marks'), 'English ' + label('eng'), goal === 'study' ? 'budget ' + label('budget') : 'experience ' + label('exp')].join('; ') +
        '. Result: ' + out.map(function (o) { return o.c + ' ' + level(o.score)[1]; }).join(', ') + '.';
      $('input[name=interest]', lead).value = goal === 'study' ? 'Study Abroad' : 'Work Visa';
      $('input[name=country]', lead).value = lastTop;
      $('input[name=qualification]', lead).value = label('qual');
      $('input[name=message]', lead).value = lastSummary;
      quiz.hidden = true; box.hidden = false; box.focus();
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('.ec-again', box).addEventListener('click', function () { box.hidden = true; quiz.hidden = false; quiz.scrollIntoView({ behavior: 'smooth' }); });
    syncGoal();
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
  $$('.wizard form').filter(function (f) { return $('.wz-step', f); }).forEach(function (form) {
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

/* ---------- redesign v2 (test site only) ---------- */
function kqFind(f) {
  var g = f.goal.value, c = f.country.value;
  var map = {
    study: { canada: 'canada.html', uk: 'uk.html', usa: 'usa.html', australia: 'australia.html', germany: 'germany.html', europe: 'student-visa.html#destinations' },
    work: { germany: 'guide-work-in-germany-from-india.html', europe: 'guide-europe-jobs-from-india-2027.html', canada: 'work-visa.html', uk: 'work-visa.html', usa: 'work-visa.html', australia: 'work-visa.html' },
    visit: { europe: 'schengen-visa.html', germany: 'schengen-visa.html' }
  };
  location.href = (map[g] && map[g][c]) || (g === 'visit' ? 'tourist-visa.html' : 'contact.html#assessment');
  return false;
}
(function () {
  /* mobile quick-action bar */
  var bar = document.createElement('nav');
  bar.className = 'mbar'; bar.setAttribute('aria-label', 'Quick actions');
  /* ad landing pages: keep visitors on the page's own short form, and use the page's call number if it sets one */
  var lpForm = document.querySelector('form.lp-form') && document.getElementById('assessment');
  var callNo = (document.body.getAttribute('data-call') || '+918595723480').replace(/[^0-9+]/g, '');
  var waNo = (document.body.getAttribute('data-wa') || '918595723480').replace(/[^0-9]/g, '');
  bar.innerHTML = '<a class="mb-call" href="tel:' + callNo + '">Call</a><a class="mb-wa" href="https://wa.me/' + waNo + '" target="_blank" rel="noopener">WhatsApp</a><a class="mb-go" href="' + (lpForm ? '#assessment' : 'contact.html#assessment') + '">' + (lpForm ? 'Check eligibility' : 'Free assessment') + '</a>';
  document.body.appendChild(bar);
  /* lift the chat assistant bubble (open shadow root) above the bar on phones */
  var tries = 0, lift = setInterval(function () {
    var host = document.getElementById('kinshu-chatbot');
    if (host && host.shadowRoot) {
      var st = document.createElement('style');
      st.textContent = '@media (max-width: 640px) { .fab { bottom: 84px !important; } }';
      host.shadowRoot.appendChild(st);
      clearInterval(lift);
    }
    if (++tries > 60) clearInterval(lift);
  }, 250);
  /* blog filters */
  var fb = document.querySelectorAll('.filters button');
  if (fb.length) {
    var cards = document.querySelectorAll('.guide-card');
    fb.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var f = btn.getAttribute('data-f');
        fb.forEach(function (x) { x.setAttribute('aria-pressed', x === btn ? 'true' : 'false'); });
        cards.forEach(function (card) {
          var k = (card.querySelector('.kicker') || {}).textContent || '';
          var work = !!card.closest('#europe-countries') || k.trim() === 'Europe';
          var show = f === 'all' || (f === 'work' ? work : f === 'study' ? !work : k.trim() === f);
          card.style.display = show ? '' : 'none';
          if (show) card.classList.add('in');
        });
        document.querySelectorAll('main section').forEach(function (sec) {
          var cs = sec.querySelectorAll('.guide-card');
          if (cs.length) sec.style.display = Array.prototype.some.call(cs, function (c) { return c.style.display !== 'none'; }) ? '' : 'none';
        });
      });
    });
  }
})();

/* light / dark switch next to Free Assessment */
(function () {
  var wrap = document.querySelector('.header .wrap');
  if (!wrap) return;
  var root = document.documentElement;
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'theme-toggle';
  btn.innerHTML = '<svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>' +
    '<svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  function label() {
    var light = root.getAttribute('data-theme') === 'light';
    btn.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
    btn.title = light ? 'Dark theme' : 'Light theme';
  }
  label();
  btn.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('kq-theme', next); } catch (e) { /* private mode: the switch still works for this page */ }
    label();
  });
  var burger = wrap.querySelector('.burger');
  wrap.insertBefore(btn, burger || null);
})();

/* eligibility checker: one question at a time, with a progress bar */
(function () {
  var quiz = document.getElementById('ec');
  if (!quiz) return;
  var all = function () { return Array.prototype.slice.call(quiz.querySelectorAll('.ec-q')); };
  var steps = function () { return all().filter(function (f) { return !f.hidden; }); };
  var submit = quiz.querySelector('button[type=submit]');
  var msg = quiz.querySelector('.ec-msg');
  var first = all()[0];
  if (!submit || !first) return;
  var bar = document.createElement('div');
  bar.className = 'ec-progress';
  bar.innerHTML = '<small></small><div class="ec-track"><span></span></div>';
  first.parentNode.insertBefore(bar, first);
  var back = document.createElement('button');
  back.type = 'button'; back.className = 'btn btn-ghost-dark ec-back'; back.textContent = '← Back';
  var next = document.createElement('button');
  next.type = 'button'; next.className = 'btn btn-red ec-next'; next.textContent = 'Next →';
  var navWrap = document.createElement('div');
  navWrap.className = 'ec-nav';
  submit.parentNode.insertBefore(navWrap, submit);
  navWrap.appendChild(back); navWrap.appendChild(next); navWrap.appendChild(submit);
  var cur = 0;
  function answered(f) { return !!f.querySelector('input:checked'); }
  function show() {
    var s = steps();
    if (cur > s.length - 1) cur = s.length - 1;
    if (cur < 0) cur = 0;
    all().forEach(function (f) { f.classList.add('ec-off'); });
    s[cur].classList.remove('ec-off');
    bar.querySelector('small').textContent = 'Question ' + (cur + 1) + ' of ' + s.length;
    bar.querySelector('span').style.width = ((cur + 1) / s.length * 100) + '%';
    back.style.visibility = cur === 0 ? 'hidden' : 'visible';
    var last = cur === s.length - 1;
    next.hidden = last; submit.hidden = !last;
    if (msg) msg.textContent = '';
  }
  quiz.classList.add('ec-steps');
  quiz.addEventListener('change', function (e) {
    if (e.target.type !== 'radio') return;
    setTimeout(function () { if (cur < steps().length - 1) { cur++; show(); } }, 280);
  });
  next.addEventListener('click', function () {
    if (!answered(steps()[cur])) { if (msg) msg.textContent = 'Please pick an answer to go on.'; return; }
    cur++; show();
  });
  back.addEventListener('click', function () { cur--; show(); });
  var again = document.querySelector('#ec-result .ec-again');
  if (again) again.addEventListener('click', function () { cur = 0; show(); });
  show();
})();

/* guides: "In short" box from the page summary, and an "On this page" contents list */
(function () {
  var body = document.querySelector('.guide-body');
  var wrap = document.querySelector('.wrap.guide');
  if (!body || !wrap) return;
  var meta = document.querySelector('meta[name="description"]');
  var text = meta ? meta.getAttribute('content') : '';
  var colon = text.indexOf(':');
  if (colon > 0) {
    var items = [], depth = 0, buf = '', rest = text.slice(colon + 1);
    for (var i = 0; i < rest.length; i++) {
      var ch = rest[i];
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && rest[i + 1] === ' ' && depth === 0) { items.push(buf); buf = ''; i++; continue; }
      buf += ch;
    }
    items.push(buf);
    items = items.map(function (t) { return t.replace(/\.$/, '').trim(); }).filter(Boolean);
    if (items.length >= 2) {
      var box = document.createElement('aside');
      box.className = 'key-facts';
      var h = document.createElement('b'); h.textContent = 'In short';
      var ul = document.createElement('ul');
      items.forEach(function (t) { var li = document.createElement('li'); li.textContent = t.charAt(0).toUpperCase() + t.slice(1); ul.appendChild(li); });
      box.appendChild(h); box.appendChild(ul);
      body.parentNode.insertBefore(box, body);
    }
  }
  var heads = Array.prototype.slice.call(body.querySelectorAll('h2'));
  if (heads.length < 3) return;
  var toc = document.createElement('nav');
  toc.className = 'toc';
  toc.setAttribute('aria-label', 'On this page');
  var title = document.createElement('b'); title.textContent = 'On this page';
  var list = document.createElement('ol');
  heads.forEach(function (h2, n) {
    if (!h2.id) h2.id = 'sec-' + (n + 1);
    var a = document.createElement('a'); a.href = '#' + h2.id; a.textContent = h2.textContent;
    var li = document.createElement('li'); li.appendChild(a); list.appendChild(li);
  });
  toc.appendChild(title); toc.appendChild(list);
  wrap.classList.add('has-toc');
  wrap.insertBefore(toc, wrap.firstChild);
  if ('IntersectionObserver' in window) {
    var links = toc.querySelectorAll('a');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var k = heads.indexOf(en.target);
        for (var j = 0; j < links.length; j++) links[j].classList.toggle('on', j === k);
      });
    }, { rootMargin: '-20% 0px -70% 0px' });
    heads.forEach(function (h2) { io.observe(h2); });
  }
})();
