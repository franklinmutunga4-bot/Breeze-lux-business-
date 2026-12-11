(function () {
  var API = window.BREEZE_API || '';
  var KEY = 'breezeSession';

  function sw() { return document.documentElement.lang === 'sw'; }
  function t(en, s) { return sw() ? s : en; }
  function connected() { return API.indexOf('https://') === 0; }

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }
  function save(user) {
    try {
      if (user) localStorage.setItem(KEY, JSON.stringify(user));
      else localStorage.removeItem(KEY);
    } catch (e) {}
  }

  function api(payload) {
    return fetch(API, { method: 'POST', body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); });
  }

  function normPhone(p) {
    p = String(p || '').replace(/[^\d+]/g, '');
    if (p.charAt(0) === '+') p = p.slice(1);
    if (/^0\d{9}$/.test(p)) p = '254' + p.slice(1);
    else if (/^[17]\d{8}$/.test(p)) p = '254' + p;
    return p;
  }

  function closeMenus() {
    document.querySelectorAll('.menu-toggle').forEach(function (c) { c.checked = false; });
  }

  /* ---------- Styles for the window and the toast ---------- */
  var css = document.createElement('style');
  css.textContent = [
    '.bl-overlay{position:fixed;inset:0;z-index:300;display:flex;align-items:center;justify-content:center;padding:1rem;background:rgba(11,37,69,.55);font-family:Arial,sans-serif;opacity:0;visibility:hidden;transition:opacity .3s ease,visibility 0s linear .35s}',
    '.bl-overlay.is-open{opacity:1;visibility:visible;transition:opacity .3s ease,visibility 0s}',
    '.bl-modal{position:relative;width:100%;max-width:400px;max-height:92vh;overflow-y:auto;background:#fff;color:#3a3335;border-radius:16px;padding:1.6rem 1.4rem 1.4rem;box-shadow:0 20px 60px rgba(0,0,0,.35);transform:translateY(34px) scale(.94);opacity:0;transition:transform .5s cubic-bezier(.34,1.56,.64,1),opacity .3s ease}',
    '.bl-overlay.is-open .bl-modal{transform:none;opacity:1}',
    '.bl-close{position:absolute;top:.5rem;right:.7rem;border:0;background:none;font-size:1.8rem;line-height:1;color:#6b6265;cursor:pointer}',
    '.bl-tabs{display:flex;margin:0 0 1.2rem;border-bottom:1px solid #e0dadd}',
    '.bl-tabs[hidden]{display:none}',
    '.bl-tab{flex:1;padding:.7rem 0;border:0;border-bottom:3px solid transparent;background:none;font:inherit;font-weight:700;color:#6b6265;cursor:pointer;transition:color .25s ease,border-color .25s ease}',
    '.bl-tab.is-on{color:#0b2545;border-bottom-color:#7fd8d0}',
    '.bl-body.bl-swap{animation:blSwap .4s cubic-bezier(.22,1,.36,1)}',
    '@keyframes blSwap{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}',
    '.bl-title{margin:0 1.5rem .5rem 0;font-family:Georgia,serif;font-size:1.35rem;color:#0b2545}',
    '.bl-text{margin:0 0 1rem;font-size:.92rem;line-height:1.6;color:#6b6265}',
    '.bl-field{margin-bottom:.9rem}',
    '.bl-field label{display:block;margin-bottom:.35rem;font-size:.88rem;font-weight:700;color:#0b2545}',
    '.bl-field input[type=text],.bl-field input[type=tel],.bl-field input[type=email],.bl-field input[type=password]{width:100%;padding:.75rem .85rem;border:1px solid #d8d2d5;border-radius:8px;background:#fbfafa;font:inherit;font-size:1rem;color:#3a3335;transition:box-shadow .2s ease,border-color .2s ease}',
    '.bl-field input:focus{outline:none;border-color:#7fd8d0;box-shadow:0 0 0 2px #7fd8d0}',
    '.bl-show{display:flex;align-items:center;gap:.5rem;margin:-.2rem 0 1rem;font-size:.85rem;color:#6b6265}',
    '.bl-submit{width:100%;padding:.9rem;border:0;border-radius:999px;background:#0b2545;color:#fff;font:inherit;font-weight:700;font-size:1rem;cursor:pointer;transition:transform .2s ease,opacity .2s ease}',
    '.bl-submit:active{transform:scale(.98)}',
    '.bl-submit:disabled{opacity:.6;cursor:wait}',
    '.bl-msg{margin-top:.9rem;padding:.7rem .85rem;border-radius:8px;background:#fdecec;color:#8a2c33;font-size:.88rem;line-height:1.5}',
    '.bl-msg.is-ok{background:#e6f6f3;color:#17614f}',
    '.bl-msg[hidden]{display:none}',
    '.bl-help{margin-top:.9rem;text-align:center;font-size:.85rem;color:#6b6265}',
    '.bl-link{border:0;background:none;padding:0;font:inherit;color:#13677a;text-decoration:underline;cursor:pointer}',
    '.bl-toast{position:fixed;left:50%;bottom:1.5rem;z-index:310;transform:translateX(-50%);max-width:90%;padding:.8rem 1.2rem;border-radius:999px;background:#0b2545;color:#fff;font:600 .9rem Arial,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.3);animation:blToast 3.2s ease forwards}',
    '@keyframes blToast{0%{opacity:0;transform:translate(-50%,16px)}10%,85%{opacity:1;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,16px)}}',
    '@media (prefers-reduced-motion:reduce){.bl-overlay,.bl-modal,.bl-body.bl-swap,.bl-toast{transition:none;animation:none}.bl-toast{opacity:1}}'
  ].join('\n');
  document.head.appendChild(css);

  function toast(text) {
    var el = document.createElement('div');
    el.className = 'bl-toast';
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 3300);
  }

  /* ---------- Header panel: show the right block ---------- */
  function renderPanel() {
    var u = load();
    document.querySelectorAll('[data-auth="out"]').forEach(function (el) { el.hidden = !!u; });
    document.querySelectorAll('[data-auth="in"]').forEach(function (el) { el.hidden = !u; });
    document.querySelectorAll('.account-name').forEach(function (el) {
      el.textContent = u ? String(u.name || '').split(' ')[0] : '';
    });
  }

  /* ---------- Fill known details into booking and feedback forms ---------- */
  function prefill() {
    var u = load();
    if (!u) return;
    [['customerName', u.name], ['name', u.name], ['phone', u.phone ? '0' + String(u.phone).replace(/^254/, '') : ''], ['email', u.email]]
      .forEach(function (pair) {
        var el = document.getElementById(pair[0]);
        if (el && !el.value && pair[1]) el.value = pair[1];
      });
  }

  /* ---------- Log in / create account / forgot password window ---------- */
  var overlay = null, tabs = null, body = null, resetEmail = '';

  function closeModal() {
    if (overlay) overlay.classList.remove('is-open');
    document.body.style.overflow = '';
  }

  function buildShell() {
    overlay = document.createElement('div');
    overlay.className = 'bl-overlay';
    overlay.innerHTML =
      '<div class="bl-modal" role="dialog" aria-modal="true">' +
      '<button type="button" class="bl-close" aria-label="Close">&times;</button>' +
      '<div class="bl-tabs"></div><div class="bl-body"></div></div>';
    document.body.appendChild(overlay);
    tabs = overlay.querySelector('.bl-tabs');
    body = overlay.querySelector('.bl-body');
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay || e.target.classList.contains('bl-close')) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeModal();
    });
    overlay.offsetWidth; // let the starting (hidden) look paint before animating in
  }

  function openModal(view) {
    closeMenus();
    if (!overlay) buildShell();
    showView(view);
    overlay.classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }

  function field(id, label, type, extra) {
    return '<div class="bl-field"><label for="' + id + '">' + label + '</label><input type="' + type + '" id="' + id + '" ' + (extra || '') + '></div>';
  }
  function showPass() {
    return '<label class="bl-show"><input type="checkbox" id="blShow"> ' + t('Show password', 'Onyesha nenosiri') + '</label>';
  }

  function showView(view) {
    var h = '';
    var withTabs = view === 'login' || view === 'signup';
    tabs.hidden = !withTabs;
    if (withTabs) {
      tabs.innerHTML =
        '<button type="button" class="bl-tab' + (view === 'login' ? ' is-on' : '') + '" data-view="login">' + t('Log In', 'Ingia') + '</button>' +
        '<button type="button" class="bl-tab' + (view === 'signup' ? ' is-on' : '') + '" data-view="signup">' + t('Create Account', 'Fungua Akaunti') + '</button>';
    }

    h += '<form id="blForm" novalidate>';
    if (view === 'signup') {
      h += field('blName', t('Full name', 'Jina kamili'), 'text', 'autocomplete="name"');
      h += field('blPhone', t('Phone number', 'Namba ya simu'), 'tel', 'autocomplete="tel" placeholder="07XX XXX XXX"');
      h += field('blEmail', t('Email (used to recover your account)', 'Barua pepe (hutumika kurejesha akaunti)'), 'email', 'autocomplete="email"');
      h += field('blPass', t('Password (at least 8 characters)', 'Nenosiri (angalau herufi 8)'), 'password', 'autocomplete="new-password"');
      h += showPass();
      h += '<button type="submit" class="bl-submit">' + t('Create Account', 'Fungua Akaunti') + '</button>';
    } else if (view === 'forgot') {
      h += '<h3 class="bl-title">' + t('Forgot your password?', 'Umesahau nenosiri?') + '</h3>';
      h += '<p class="bl-text">' + t('Enter the email you used to create your account and we will send you a 6-digit code.', 'Weka barua pepe uliyotumia kufungua akaunti nasi tutakutumia nambari ya tarakimu 6.') + '</p>';
      h += field('blEmail', t('Email', 'Barua pepe'), 'email', 'autocomplete="email"');
      h += '<button type="submit" class="bl-submit">' + t('Send Code', 'Tuma Nambari') + '</button>';
    } else if (view === 'reset') {
      h += '<h3 class="bl-title">' + t('Check your email', 'Angalia barua pepe yako') + '</h3>';
      h += '<p class="bl-text">' + t('If an account exists for ', 'Kama akaunti ipo kwa ') + '<strong></strong>' + t(', we sent a 6-digit code. It works for 15 minutes. Check your spam folder too.', ', tumetuma nambari ya tarakimu 6. Inafanya kazi kwa dakika 15. Angalia pia folda ya spam.') + '</p>';
      h += field('blCode', t('6-digit code', 'Nambari ya tarakimu 6'), 'text', 'inputmode="numeric" autocomplete="one-time-code" maxlength="6"');
      h += field('blPass', t('New password (at least 8 characters)', 'Nenosiri jipya (angalau herufi 8)'), 'password', 'autocomplete="new-password"');
      h += showPass();
      h += '<button type="submit" class="bl-submit">' + t('Reset Password', 'Weka Nenosiri Jipya') + '</button>';
    } else {
      h += field('blId', t('Phone number or email', 'Namba ya simu au barua pepe'), 'text', 'autocomplete="username"');
      h += field('blPass', t('Password', 'Nenosiri'), 'password', 'autocomplete="current-password"');
      h += showPass();
      h += '<button type="submit" class="bl-submit">' + t('Log In', 'Ingia') + '</button>';
    }
    h += '<div class="bl-msg" id="blMsg" role="alert" hidden></div>';
    if (view === 'login') {
      h += '<p class="bl-help"><button type="button" class="bl-link" data-view="forgot">' + t('Forgot your password?', 'Umesahau nenosiri?') + '</button></p>';
    } else if (view === 'forgot' || view === 'reset') {
      h += '<p class="bl-help"><button type="button" class="bl-link" data-view="login">' + t('Back to log in', 'Rudi kuingia') + '</button>' +
           (view === 'reset' ? ' &middot; <button type="button" class="bl-link" data-view="forgot">' + t('Send a new code', 'Tuma nambari mpya') + '</button>' : '') + '</p>';
    }
    h += '</form>';

    body.innerHTML = h;
    body.classList.remove('bl-swap');
    body.offsetWidth;
    body.classList.add('bl-swap');

    if (view === 'reset') body.querySelector('strong').textContent = resetEmail;
    if (view === 'forgot' && resetEmail) body.querySelector('#blEmail').value = resetEmail;

    var pass = body.querySelector('#blPass');
    var showBox = body.querySelector('#blShow');
    if (showBox) showBox.addEventListener('change', function () { pass.type = showBox.checked ? 'text' : 'password'; });

    var msg = body.querySelector('#blMsg');
    function fail(text) { msg.className = 'bl-msg'; msg.textContent = text; msg.hidden = false; }
    function val(id) { var el = body.querySelector('#' + id); return el ? el.value.trim() : ''; }
    function offline() {
      fail(t('Accounts are not switched on yet. Please contact us on WhatsApp.', 'Akaunti bado hazijawashwa. Tafadhali wasiliana nasi kwa WhatsApp.'));
    }
    function netFail() {
      fail(t('Could not connect. Check your internet and try again.', 'Imeshindwa kuunganisha. Angalia intaneti yako ujaribu tena.'));
    }
    function signedIn(res) {
      save({ token: res.token, name: res.user.name, phone: res.user.phone, email: res.user.email });
      closeModal();
      renderPanel();
      prefill();
      document.dispatchEvent(new CustomEvent('breeze-auth'));
      toast(t('Welcome, ', 'Karibu, ') + String(res.user.name).split(' ')[0] + '!');
    }

    body.querySelector('#blForm').addEventListener('submit', function (e) {
      e.preventDefault();
      msg.hidden = true;
      var payload, onOk;

      if (view === 'signup') {
        var name = val('blName'), phone = normPhone(val('blPhone')), email = val('blEmail');
        if (name.length < 2) return fail(t('Please enter your name.', 'Tafadhali weka jina lako.'));
        if (!/^254\d{9}$/.test(phone)) return fail(t('Please enter a valid Kenyan phone number, like 0712 345 678.', 'Tafadhali weka namba sahihi ya simu, mfano 0712 345 678.'));
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(t('Please enter a valid email. We use it if you forget your password.', 'Tafadhali weka barua pepe sahihi. Tunaitumia ukisahau nenosiri.'));
        if (pass.value.length < 8) return fail(t('Your password needs at least 8 characters.', 'Nenosiri lako linahitaji angalau herufi 8.'));
        payload = { action: 'signup', name: name, phone: phone, email: email, password: pass.value };
        onOk = signedIn;
      } else if (view === 'forgot') {
        var fe = val('blEmail').toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(fe)) return fail(t('Please enter a valid email address.', 'Tafadhali weka barua pepe sahihi.'));
        payload = { action: 'forgot', email: fe };
        onOk = function () { resetEmail = fe; showView('reset'); };
      } else if (view === 'reset') {
        var code = val('blCode');
        if (!/^\d{6}$/.test(code)) return fail(t('Please enter the 6-digit code from your email.', 'Tafadhali weka nambari ya tarakimu 6 kutoka barua pepe yako.'));
        if (pass.value.length < 8) return fail(t('Your new password needs at least 8 characters.', 'Nenosiri jipya linahitaji angalau herufi 8.'));
        payload = { action: 'reset', email: resetEmail, code: code, password: pass.value };
        onOk = signedIn;
      } else {
        var id = val('blId');
        if (!id || !pass.value) return fail(t('Please fill in both fields.', 'Tafadhali jaza sehemu zote mbili.'));
        payload = { action: 'login', id: id.indexOf('@') > -1 ? id : normPhone(id), password: pass.value };
        onOk = signedIn;
      }

      if (!connected()) return offline();

      var btn = body.querySelector('.bl-submit');
      btn.disabled = true;
      api(payload).then(function (res) {
        btn.disabled = false;
        if (!res || !res.ok) return fail((res && res.error) || t('Something went wrong. Please try again.', 'Kuna hitilafu. Tafadhali jaribu tena.'));
        onOk(res);
      }).catch(function () {
        btn.disabled = false;
        netFail();
      });
    });

    var first = body.querySelector('input[type=text], input[type=tel], input[type=email]');
    if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, 350);
  }

  // Tabs and "forgot password" links switch the view inside the same window
  document.addEventListener('click', function (e) {
    var link = e.target.closest('.bl-overlay [data-view]');
    if (link) showView(link.dataset.view);
  });

  function logout() {
    var u = load();
    if (u && u.token && connected()) api({ action: 'logout', token: u.token }).catch(function () {});
    save(null);
    closeMenus();
    renderPanel();
    document.dispatchEvent(new CustomEvent('breeze-auth'));
    toast(t('You are logged out.', 'Umetoka kwenye akaunti.'));
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-account]');
    if (!btn) return;
    var what = btn.dataset.account;
    if (what === 'logout') logout();
    else openModal(what === 'signup' ? 'signup' : 'login');
  });

  /* ---------- Start ---------- */
  renderPanel();
  prefill();

  // Check the saved login is still valid; only sign out if the server says so
  var current = load();
  if (current && current.token && connected()) {
    api({ action: 'me', token: current.token }).then(function (res) {
      if (res && res.ok) {
        save({ token: current.token, name: res.user.name, phone: res.user.phone, email: res.user.email });
      } else if (res && res.code === 'auth') {
        save(null);
      }
      renderPanel();
    }).catch(function () {});
  }

  window.BreezeAccount = {
    user: load,
    token: function () { var u = load(); return u ? u.token : ''; },
    api: api,
    connected: connected
  };
})();
