/* PD Solutions — Шинэ ажилтны систем */
(function () {
  'use strict';
  var C = window.PD_CONTENT;
  var CFG = window.PD_CONFIG || {};
  var DEMO = !(CFG.supabaseUrl && CFG.supabaseKey);
  var root = document.getElementById('app');

  // ------------------------------------------------------------------ туслах
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var isoOf = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var todayISO = function () { return isoOf(new Date()); };
  var parseISO = function (s) { if (!s) return null; var p = String(s).slice(0, 10).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  var addDays = function (s, n) { var d = parseISO(s); d.setDate(d.getDate() + n); return isoOf(d); };
  var fmt = function (s) { if (!s) return '—'; var d = String(s).length <= 10 ? parseISO(s) : new Date(s); return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()); };
  var dayIndex = function (start) { var s = parseISO(start); if (!s) return 0; return Math.floor((parseISO(todayISO()) - s) / 86400000) + 1; };
  var yearsSince = function (start) { var s = parseISO(start); if (!s) return 0; return Math.max(0, (parseISO(todayISO()) - s) / (365.25 * 86400000)); };
  var unitOf = function (id) { return C.units.find(function (u) { return u.id === id; }) || null; };
  var famOf = function (id) { return C.families[id] || null; };
  var levelOf = function (id) { return C.levels.find(function (l) { return l.id === id; }) || null; };
  var firstName = function (n) { var p = String(n || '').trim().split(/[\s.]+/).filter(Boolean); return p.length ? p[p.length - 1] : ''; };
  var initial = function (n) { var f = firstName(n); return f ? f.charAt(0).toUpperCase() : '?'; };
  var halfYear = function () { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() < 6 ? 'I' : 'II'); };
  var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  // монгол дэс тооны нөхцөл: 1, 4, 9, 40, 90 → «дэх», бусад → «дахь»
  var ord = function (n) { var u = n % 10, t = Math.floor(n / 10) % 10; if (u) return (u === 1 || u === 4 || u === 9) ? 'дэх' : 'дахь'; if (t) return (t === 4 || t === 9) ? 'дэх' : 'дахь'; return 'дахь'; };
  var dayLabel = function (d) { return d + ' ' + ord(d) + ' өдөр'; };

  function parseLogin(login) {
    var s = String(login || '').trim();
    if (s.indexOf('@') >= 0) {
      var e = s.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error('Имэйл хаяг буруу байна');
      return { email: e, phone: null };
    }
    var d = s.replace(/\D/g, '');
    if (d.length === 11 && d.indexOf('976') === 0) d = d.slice(3);
    if (d.length !== 8) throw new Error('Утасны дугаар 8 оронтой байна');
    return { email: 'utas' + d + '@pdsolutions.mn', phone: d };
  }

  function human(e) {
    var m = (e && (e.message || e.error_description || e.msg)) || String(e);
    var map = [
      [/invalid login credentials/i, 'Утас, имэйл эсвэл нууц үг буруу байна'],
      [/already registered|already exists|user_already_exists/i, 'Энэ утас, имэйлээр бүртгэл үүссэн байна. Нэвтэрнэ үү.'],
      [/database error saving new user|signup_code_invalid/i, 'Бүртгэлийн код буруу байна. Кодыг Хүний нөөцөөс авна.'],
      [/at least 6|password should be|weak_password/i, 'Нууц үг 6-аас доошгүй тэмдэгттэй байна'],
      [/email not confirmed/i, 'Имэйл баталгаажуулалт асаалттай байна. Админ Supabase-ийн «Confirm email» тохиргоог унтраана.'],
      [/forbidden/i, 'Энэ үйлдэлд эрх хүрэхгүй байна'],
      [/already_reviewed/i, 'Тайлан үнэлэгдсэн тул засах боломжгүй'],
      [/self_manager/i, 'Ажилтныг өөрт нь удирдлага болгож болохгүй'],
      [/not_submitted/i, 'Тайлан илгээгдээгүй байна'],
      [/could not find the (table|function)|schema cache|does not exist/i, 'Өгөгдлийн сан бүрэн үүсээгүй байна. Тохиргооны 3-р алхмын SQL кодыг Supabase-д ажиллуулна уу.'],
      [/failed to fetch|networkerror|network request failed/i, 'Сүлжээ тасарсан байна. Дахин оролдоно уу.'],
      [/rate limit|too many/i, 'Хэт олон оролдлого хийлээ. Хэсэг хүлээгээд дахин оролдоно уу.']
    ];
    for (var i = 0; i < map.length; i++) if (map[i][0].test(m)) return map[i][1];
    return m;
  }

  function promo(scores, kpi, years) {
    var pts = C.skills.reduce(function (s, k) { return s + clamp(Number(scores && scores[k.id]) || 0, 1, 5); }, 0);
    var skill = clamp(30 + 2 * pts, 0, 100);
    var ex = C.experience.find(function (e) { return years < e.max; }) || C.experience[C.experience.length - 1];
    var k = clamp(Number(kpi) || 0, 0, 100);
    var total = Math.round((0.4 * skill + 0.4 * k + 0.2 * ex.pct) * 10) / 10;
    var dec = C.decisions.find(function (d) { return total >= d.min; });
    return { pts: pts, skill: skill, exp: ex.pct, expLabel: ex.label, kpi: k, total: total, decision: dec.text };
  }
  function gradeOf(points) { return C.grades.find(function (g) { return points >= g.min; }); }
  function sumScores(s) { return C.skills.reduce(function (a, k) { return a + (Number(s && s[k.id]) || 0); }, 0); }

  // ------------------------------------------------------------------ өгөгдлийн давхарга
  function makeSupabase() {
    var sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'pd-ajiltan-auth' }
    });
    var chk = function (res) { if (res.error) throw res.error; return res.data; };
    return {
      kind: 'supabase',
      session: function () { return sb.auth.getSession().then(function (r) { return r.data.session ? r.data.session.user.id : null; }); },
      signUp: function (f) {
        var L = parseLogin(f.login);
        return sb.auth.signUp({ email: L.email, password: f.password, options: { data: {
          full_name: f.fullName, login: f.login.trim(), phone: L.phone, unit: f.unit, position: f.position, start_date: f.startDate, code: f.code } } })
          .then(function (r) { if (r.error) throw r.error; if (!r.data.session) throw new Error('Email not confirmed'); return r.data.user.id; });
      },
      signIn: function (f) {
        var L = parseLogin(f.login);
        return sb.auth.signInWithPassword({ email: L.email, password: f.password }).then(function (r) { if (r.error) throw r.error; return r.data.user.id; });
      },
      signOut: function () { return sb.auth.signOut(); },
      load: function () {
        return Promise.all([
          sb.from('profiles').select('*'), sb.from('reports').select('*'), sb.from('checklist').select('*'),
          sb.from('assessments').select('*').order('created_at', { ascending: false })
        ]).then(function (r) { return { profiles: chk(r[0]), reports: chk(r[1]), checklist: chk(r[2]), assessments: chk(r[3]) }; });
      },
      setCheck: function (uid, item, done) {
        var q = done ? sb.from('checklist').insert({ user_id: uid, item: item }) : sb.from('checklist').delete().eq('user_id', uid).eq('item', item);
        return q.then(function (r) { if (r.error && r.error.code !== '23505') throw r.error; });
      },
      saveReport: function (kind, answers, self, submit) { return sb.rpc('save_my_report', { p_kind: kind, p_answers: answers, p_self: self, p_submit: submit }).then(chk); },
      reviewReport: function (id, review) { return sb.rpc('review_report', { p_id: id, p_review: review }).then(chk); },
      addAssessment: function (a) { return sb.rpc('add_assessment', { p_user: a.user, p_period: a.period, p_scores: a.scores, p_kpi: a.kpi, p_years: a.years, p_note: a.note }).then(chk); },
      updateMe: function (p) { return sb.rpc('update_my_profile', { p_patch: p }).then(chk); },
      adminUpdate: function (id, p) { return sb.rpc('admin_update_profile', { p_id: id, p_patch: p }).then(chk); },
      adminSetPassword: function (id, pw) { return sb.rpc('admin_set_password', { p_id: id, p_password: pw }).then(chk); },
      getCode: function () { return sb.rpc('get_signup_code').then(chk); },
      handbookKey: function () { return sb.rpc('get_handbook_key').then(chk); },
      setCode: function (c) { return sb.rpc('set_signup_code', { p_code: c }).then(chk); },
      resetEmail: function (email) { return sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }).then(function (r) { if (r.error) throw r.error; }); },
      newPassword: function (pw) { return sb.auth.updateUser({ password: pw }).then(function (r) { if (r.error) throw r.error; }); },
      onRecovery: function (cb) { sb.auth.onAuthStateChange(function (ev) { if (ev === 'PASSWORD_RECOVERY') cb(); }); }
    };
  }

  function makeDemo() {
    var KEY = 'pd-ajiltan-demo-v1';
    var read = function () { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } };
    var db = read() || { users: [], profiles: [], reports: [], checklist: [], assessments: [], code: 'PD2026', session: null };
    var save = function () { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* хувийн горим */ } };
    var uuid = function () { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36); };
    var hash = function (s) {
      if (window.crypto && crypto.subtle) {
        return crypto.subtle.digest('SHA-256', new TextEncoder().encode('pd:' + s)).then(function (b) {
          return Array.from(new Uint8Array(b)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
        });
      }
      return Promise.resolve('plain:' + s);
    };
    var me = function () { return db.profiles.find(function (p) { return p.id === db.session; }); };
    var isHr = function () { var m = me(); return !!m && (m.role === 'hr' || m.role === 'admin'); };
    var isMgrOf = function (uid) { var p = db.profiles.find(function (x) { return x.id === uid; }); return !!p && p.manager_id === db.session; };
    var visible = function (uid) { return uid === db.session || isMgrOf(uid) || isHr(); };
    var fail = function (m) { return Promise.reject(new Error(m)); };
    var api = {
      kind: 'demo',
      session: function () { return Promise.resolve(db.session && me() ? db.session : null); },
      signUp: function (f) {
        var L; try { L = parseLogin(f.login); } catch (e) { return Promise.reject(e); }
        if (db.users.some(function (u) { return u.email === L.email; })) return fail('already registered');
        if ((f.code || '').trim() !== db.code) return fail('signup_code_invalid');
        if (String(f.password).length < 6) return fail('weak_password');
        return hash(f.password).then(function (h) {
          var id = uuid(); var first = !db.profiles.some(function (p) { return p.role === 'admin'; });
          db.users.push({ id: id, email: L.email, pw: h });
          db.profiles.push({ id: id, full_name: f.fullName, login: f.login.trim(), phone: L.phone, email: L.phone ? null : L.email, unit: f.unit || null,
            position: f.position || '', level: null, manager_id: null, role: first ? 'admin' : 'employee', status: first ? 'confirmed' : 'pending',
            start_date: f.startDate || todayISO(), created_at: new Date().toISOString() });
          db.session = id; save(); return id;
        });
      },
      signIn: function (f) {
        var L; try { L = parseLogin(f.login); } catch (e) { return Promise.reject(e); }
        var u = db.users.find(function (x) { return x.email === L.email; });
        return hash(f.password).then(function (h) { if (!u || u.pw !== h) throw new Error('Invalid login credentials'); db.session = u.id; save(); return u.id; });
      },
      signOut: function () { db.session = null; save(); return Promise.resolve(); },
      load: function () {
        db = read() || db; var m = me() || {};
        return Promise.resolve({
          profiles: db.profiles.filter(function (p) { return visible(p.id) || p.id === m.manager_id; }),
          reports: db.reports.filter(function (r) { return visible(r.user_id); }),
          checklist: db.checklist.filter(function (c) { return visible(c.user_id); }),
          assessments: db.assessments.filter(function (a) { return visible(a.user_id); }).sort(function (a, b) { return b.created_at.localeCompare(a.created_at); })
        });
      },
      setCheck: function (uid, item, done) {
        if (uid !== db.session) return fail('forbidden');
        db.checklist = db.checklist.filter(function (c) { return !(c.user_id === uid && c.item === item); });
        if (done) db.checklist.push({ user_id: uid, item: item, done_at: new Date().toISOString() });
        save(); return Promise.resolve();
      },
      saveReport: function (kind, answers, self, submit) {
        var r = db.reports.find(function (x) { return x.user_id === db.session && x.kind === kind; });
        if (r && r.status === 'reviewed') return fail('already_reviewed');
        var now = new Date().toISOString();
        if (!r) { r = { id: uuid(), user_id: db.session, kind: kind, status: 'draft', submitted_at: null, review: null, reviewed_by: null, reviewed_at: null }; db.reports.push(r); }
        r.answers = answers; r.self_scores = self; r.updated_at = now;
        if (submit) { r.status = 'submitted'; r.submitted_at = now; }
        save(); return Promise.resolve(r);
      },
      reviewReport: function (id, review) {
        var r = db.reports.find(function (x) { return x.id === id; });
        if (!r) return fail('not_found');
        if (!(isHr() || isMgrOf(r.user_id))) return fail('forbidden');
        if (r.status === 'draft') return fail('not_submitted');
        r.review = review; r.status = 'reviewed'; r.reviewed_by = db.session; r.reviewed_at = new Date().toISOString();
        save(); return Promise.resolve(r);
      },
      addAssessment: function (a) {
        if (!(isHr() || isMgrOf(a.user))) return fail('forbidden');
        var c = promo(a.scores, a.kpi, a.years);
        var row = { id: uuid(), user_id: a.user, period: a.period, scores: a.scores, kpi: a.kpi, years: a.years, total: c.total, note: a.note, created_by: db.session, created_at: new Date().toISOString() };
        db.assessments.push(row); save(); return Promise.resolve(row);
      },
      updateMe: function (p) { var m = me(); ['full_name', 'phone', 'position'].forEach(function (k) { if (p[k] != null) m[k] = p[k]; }); save(); return Promise.resolve(m); },
      adminUpdate: function (id, p) {
        if (!isHr()) return fail('forbidden');
        var t = db.profiles.find(function (x) { return x.id === id; }); var m = me();
        if (m.role !== 'admin' && (t.role === 'admin' || p.role === 'admin')) return fail('forbidden');
        if (p.manager_id && p.manager_id === id) return fail('self_manager');
        Object.keys(p).forEach(function (k) { t[k] = (p[k] === '' && (k === 'manager_id' || k === 'level')) ? null : p[k]; });
        if (p.manager_id) { var mg = db.profiles.find(function (x) { return x.id === p.manager_id; }); if (mg && mg.role === 'employee') mg.role = 'manager'; }
        save(); return Promise.resolve(t);
      },
      adminSetPassword: function (id, pw) {
        if (!isHr()) return fail('forbidden');
        if (String(pw).length < 6) return fail('weak_password');
        var t = db.profiles.find(function (x) { return x.id === id; });
        if (t.role === 'admin' && me().role !== 'admin') return fail('forbidden');
        return hash(pw).then(function (h) { db.users.find(function (u) { return u.id === id; }).pw = h; save(); });
      },
      getCode: function () { return Promise.resolve(isHr() ? db.code : null); },
      handbookKey: function () { return Promise.resolve(null); },
      setCode: function (c) { if (me().role !== 'admin') return fail('forbidden'); db.code = c; save(); return Promise.resolve(); },
      resetEmail: function () { return fail('Демо горимд нууц үг сэргээх имэйл илгээхгүй. Админ нууц үгийг шинэчилнэ.'); },
      newPassword: function (pw) { if (String(pw).length < 6) return fail('weak_password'); return hash(pw).then(function (h) { db.users.find(function (u) { return u.id === db.session; }).pw = h; save(); }); },
      onRecovery: function () {},
      seed: function () {
        var mgr = db.session; var t = todayISO();
        var people = [
          { n: 'Б.Тэмүүлэн', ph: '99000001', unit: 'sales_channel', pos: 'Борлуулалтын мэргэжилтэн', lvl: 'L3', start: addDays(t, -3), checks: ['d1.contract', 'd1.docs', 'd1.time', 'd1.accounts', 'w1.handbook'] },
          { n: 'Г.Номин', ph: '99000002', unit: 'finance', pos: 'Нягтлан бодогч', lvl: 'L4', start: addDays(t, -9), checks: ['d1.contract', 'd1.docs', 'd1.time', 'd1.accounts', 'd1.team', 'w1.handbook', 'w1.intro', 'finance.w1k.0', 'finance.w1d.0'],
            week1: { learned: 'Групп компаниудын бүртгэл, төлбөр батлах дараалал, ERP-ийн санхүүгийн хэсэгтэй танилцлаа.', done: 'ERP-д эрх авч анхан шатны баримтуудыг үзсэн. Сарын хаалтын хуанлийг судалсан.', help: 'MNDAHUA TECH-ийн бүртгэлийн онцлогийг тайлбарлуулах хэрэгтэй.', next: 'Сарын хаалтад оролцох, авлагын тайланг шинэчлэх' } },
          { n: 'Д.Анар', ph: '99000003', unit: 'tech_service', pos: 'Сервис инженер', lvl: 'L3', start: addDays(t, -31), checks: ['d1.contract', 'd1.docs', 'd1.time', 'd1.accounts', 'd1.team', 'w1.handbook', 'w1.intro', 'w1.values', 'tech_service.w1k.0', 'tech_service.w1k.1', 'tech_service.w1d.0', 'tech_service.w1d.1', 'tech_service.w1d.2', 'tech_service.m1k.0', 'tech_service.m1d.0', 'm1.kpi'],
            week1: { learned: 'Сервисийн дуудлагын урсгал, баталгаат ба төлбөртэй дуудлагын ялгаа.', done: 'Ахлах инженертэй 4 дуудлагад явсан.', help: '', next: 'Бие даан дуудлага хаах' }, week1Reviewed: true,
            month1: { results: '12 дуудлагад оролцож, 5-ыг бие даан хаасан.', understood: 'Камерын системийн оношлогоог сайн эзэмшсэн, гал дохиоллыг цааш сурна.', ideas: 'Сэлбэгийн үлдэгдлийг сервисийн бүртгэлтэй холбох.', goals: 'Сард 15 дуудлага хаах, дахин дуудлага 10%-иас бага' },
            self: { lead: 2, comm: 3, solve: 3, team: 4, erp: 2, skill: 3, know: 3 } }
        ];
        return Promise.all(people.map(function (x) { return hash('demo123').then(function (h) { return { x: x, h: h }; }); })).then(function (list) {
          list.forEach(function (o) {
            var x = o.x; var email = 'utas' + x.ph + '@pdsolutions.mn';
            if (db.users.some(function (u) { return u.email === email; })) return;
            var id = uuid();
            db.users.push({ id: id, email: email, pw: o.h });
            db.profiles.push({ id: id, full_name: x.n, login: x.ph, phone: x.ph, email: null, unit: x.unit, position: x.pos, level: x.lvl, manager_id: mgr, role: 'employee', status: 'probation', start_date: x.start, created_at: new Date().toISOString() });
            x.checks.forEach(function (c) { db.checklist.push({ user_id: id, item: c, done_at: new Date().toISOString() }); });
            if (x.week1) db.reports.push({ id: uuid(), user_id: id, kind: 'week1', answers: x.week1, self_scores: null, status: x.week1Reviewed ? 'reviewed' : 'submitted', submitted_at: addDays(x.start, 6) + 'T09:00:00Z', review: x.week1Reviewed ? { flag: 'ok', comment: 'Хурдан суралцаж байна. Бие даасан дуудлагаа нэмээрэй.' } : null, reviewed_by: x.week1Reviewed ? mgr : null, reviewed_at: x.week1Reviewed ? addDays(x.start, 7) + 'T09:00:00Z' : null, updated_at: new Date().toISOString() });
            if (x.month1) db.reports.push({ id: uuid(), user_id: id, kind: 'month1', answers: x.month1, self_scores: x.self, status: 'submitted', submitted_at: addDays(x.start, 29) + 'T09:00:00Z', review: null, reviewed_by: null, reviewed_at: null, updated_at: new Date().toISOString() });
          });
          if (!db.users.some(function (u) { return u.email === 'utas99000004@pdsolutions.mn'; })) {
            return hash('demo123').then(function (h) {
              var id = uuid();
              db.users.push({ id: id, email: 'utas99000004@pdsolutions.mn', pw: h });
              db.profiles.push({ id: id, full_name: 'Э.Сараа', login: '99000004', phone: '99000004', email: null, unit: 'marketing', position: 'Маркетингийн мэргэжилтэн', level: null, manager_id: null, role: 'employee', status: 'pending', start_date: t, created_at: new Date().toISOString() });
              save();
            });
          }
          save();
        });
      },
      reset: function () { try { localStorage.removeItem(KEY); } catch (e) { /* */ } }
    };
    return api;
  }

  var api = DEMO ? makeDemo() : makeSupabase();

  // ------------------------------------------------------------------ төлөв
  var S = { loading: true, uid: null, me: null, profiles: [], reports: [], checklist: [], assessments: [], authMode: 'login', authErr: '', authRoute: null, guestUnit: '', recovery: false, code: null, hr: { status: '', unit: '', q: '' } };
  var isHr = function () { return !!S.me && (S.me.role === 'hr' || S.me.role === 'admin'); };
  var isAdmin = function () { return !!S.me && S.me.role === 'admin'; };
  var profileOf = function (id) { return S.profiles.find(function (p) { return p.id === id; }) || null; };
  var team = function () { return S.profiles.filter(function (p) { return p.manager_id === S.me.id && p.status !== 'left'; }); };
  var reportOf = function (uid, kind) { return S.reports.find(function (r) { return r.user_id === uid && r.kind === kind; }) || null; };
  var doneSet = function (uid) { var s = {}; S.checklist.forEach(function (c) { if (c.user_id === uid) s[c.item] = true; }); return s; };
  var canSee = function (p) { return p && (p.id === S.me.id || p.manager_id === S.me.id || isHr()); };
  var toReview = function () {
    return S.reports.filter(function (r) { var p = profileOf(r.user_id); return r.status === 'submitted' && p && p.id !== S.me.id && (p.manager_id === S.me.id || isHr()); });
  };

  function loadAll() {
    return api.load().then(function (d) {
      S.profiles = d.profiles || []; S.reports = d.reports || []; S.checklist = d.checklist || []; S.assessments = d.assessments || [];
      S.me = profileOf(S.uid);
    });
  }

  function stageItems(u) {
    var mk = function (arr, prefix, kind) { return (arr || []).map(function (t, i) { return { id: u.id + '.' + prefix + '.' + i, text: t, kind: kind }; }); };
    return {
      d1: C.common.d1.map(function (x) { return { id: x.id, text: x.text, kind: 'do' }; }),
      w1: C.common.w1.map(function (x) { return { id: x.id, text: x.text, kind: 'know' }; }).concat(u ? mk(u.w1know, 'w1k', 'know').concat(mk(u.w1do, 'w1d', 'do')) : []),
      m1: (u ? mk(u.m1know, 'm1k', 'know').concat(mk(u.m1do, 'm1d', 'do')) : []).concat(C.common.m1.map(function (x) { return { id: x.id, text: x.text, kind: 'do' }; }))
    };
  }
  var STAGES = [
    { key: 'd1', name: 'Эхний өдөр', from: 1, to: 1 },
    { key: 'w1', name: 'Эхний 7 хоног', from: 2, to: 7, report: 'week1' },
    { key: 'm1', name: 'Эхний сар', from: 8, to: 30, report: 'month1' }
  ];
  function progress(p) {
    var u = unitOf(p.unit); var items = stageItems(u); var done = doneSet(p.id); var day = dayIndex(p.start_date);
    return STAGES.map(function (st) {
      var list = items[st.key]; var n = list.filter(function (i) { return done[i.id]; }).length; var total = list.length;
      var rep = st.report ? reportOf(p.id, st.report) : null; var repDone = !st.report || (rep && rep.status !== 'draft');
      if (st.report) { total += 1; if (repDone) n += 1; }
      var state = n >= total ? 'done' : (day >= st.from && day <= st.to ? 'now' : (day > st.to ? (p.status === 'confirmed' ? 'next' : 'late') : 'next'));
      return { key: st.key, name: st.name, n: n, total: total, state: state, list: list, done: done, report: st.report, rep: rep,
        due: p.start_date ? addDays(p.start_date, st.to - 1) : null };
    });
  }
  function reportChip(uid, kind, start) {
    var r = reportOf(uid, kind); var due = start ? addDays(start, C.reports[kind].due - 1) : null;
    var late = due && todayISO() > due;
    if (!r || r.status === 'draft') return '<span class="chip ' + (late ? 'bad' : (r ? 'warn' : '')) + '">' + (r ? 'Ноорог' : 'Бөглөөгүй') + (late ? ', хугацаа хэтэрсэн' : '') + '</span>';
    if (r.status === 'submitted') return '<span class="chip warn">Илгээсэн, үнэлгээ хүлээж буй</span>';
    return '<span class="chip ok">Үнэлсэн</span>';
  }
  function statusChip(st) { var tone = { pending: 'warn', probation: 'red', extended: 'warn', confirmed: 'ok', left: '' }[st] || ''; return '<span class="chip ' + tone + '">' + esc(C.statuses[st] || st) + '</span>'; }

  // ------------------------------------------------------------------ бүрхүүл
  function lockup(cls) { var t = document.getElementById('lockup'); return t ? t.innerHTML.replace('<svg ', '<svg class="' + (cls || 'lock') + '" role="img" aria-label="Project Development Total Solution LLC" ') : ''; }
  function shell(r, body) {
    var view = r.view;
    var tabs = [['home', 'Хөтөлбөр', 0], ['handbook', 'Гарын авлага', 0], ['career', 'Карьер, ур чадвар', 0]];
    var tm = team(); var rv = toReview().length;
    if (tm.length || S.me.role === 'manager') tabs.push(['team', 'Миний баг', S.reports.filter(function (r) { var p = profileOf(r.user_id); return r.status === 'submitted' && p && p.manager_id === S.me.id; }).length]);
    if (isHr()) tabs.push(['hr', 'Хүний нөөц', S.profiles.filter(function (p) { return p.status === 'pending'; }).length]);
    var cur = view;
    if (view === 'report') { var tp = r.b ? profileOf(r.b) : null; cur = !tp ? 'home' : (tp.manager_id === S.me.id ? 'team' : 'hr'); }
    if (view === 'person') { var pp = profileOf(r.a); cur = pp && pp.manager_id === S.me.id ? 'team' : 'hr'; }
    return '<header class="top"><div class="wrap">' + lockup() + '<span class="appname">Шинэ ажилтны систем</span><span class="spacer"></span>' +
      '<a class="who" href="#/me" title="Миний мэдээлэл"><span class="avatar" style="width:34px;height:34px;font-size:14px">' + esc(initial(S.me.full_name)) + '</span><b>' + esc(firstName(S.me.full_name) || 'Би') + '</b></a></div></header>' +
      '<nav class="tabs" aria-label="Цэс"><div class="wrap">' + tabs.map(function (t) {
        return '<a href="#/' + t[0] + '"' + (cur === t[0] ? ' aria-current="page"' : '') + '>' + t[1] + (t[2] ? '<span class="n">' + t[2] + '</span>' : '') + '</a>';
      }).join('') + '</div></nav>' +
      (DEMO ? '<div class="demo"><div class="wrap"><span>Демо горим: мэдээлэл зөвхөн энэ төхөөрөмжид хадгалагдана.</span>' + (isAdmin() && !S.profiles.some(function (p) { return p.manager_id === S.me.id; }) ? '<button class="icon-btn" data-act="seed">Жишээ ажилтан нэмэх</button>' : '') + '</div></div>' : '') +
      '<main><div class="wrap">' + body + '</div></main>';
  }

  // ------------------------------------------------------------------ нэвтрэх
  function unitOptions(sel) {
    var groups = []; C.units.forEach(function (u) { if (groups.indexOf(u.group) < 0) groups.push(u.group); });
    return '<option value="">Сонгоно уу</option>' + groups.map(function (g) {
      return '<optgroup label="' + esc(g) + '">' + C.units.filter(function (u) { return u.group === g; }).map(function (u) {
        return '<option value="' + u.id + '"' + (sel === u.id ? ' selected' : '') + '>' + esc(u.name) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
  }
  function viewAuth() {
    var m = S.authMode; var V = S.authVals || {};
    var hbNote = S.authRoute && S.authRoute.indexOf('#/handbook') === 0 ? '<p class="note" style="margin-bottom:14px">Гарын авлагыг зөвхөн PD Solutions-ийн ажилтан нэвтэрч уншина.</p>' : '';
    var av = function (n) { return esc(V[n] || ''); };
    var form;
    if (m === 'register') {
      form = '<form data-form="register" novalidate>' +
        '<label class="field"><span>Овог нэр</span><input type="text" name="fullName" autocomplete="name" required placeholder="Б.Болд" value="' + av('fullName') + '"></label>' +
        '<label class="field"><span>Утас эсвэл имэйл</span><input type="text" name="login" autocomplete="username" inputmode="email" required placeholder="99112233 эсвэл нэр@pdsolutions.mn" value="' + av('login') + '"><small>Нэвтрэхдээ үүнийгээ ашиглана</small></label>' +
        '<label class="field"><span>Нууц үг</span><input type="password" name="password" autocomplete="new-password" minlength="6" required><small>6-аас доошгүй тэмдэгт</small></label>' +
        '<label class="field"><span>Хэлтэс</span><select name="unit" required>' + unitOptions(V.unit || '') + '</select></label>' +
        '<label class="field"><span>Албан тушаал</span><input type="text" name="position" placeholder="Жишээ нь: Борлуулалтын мэргэжилтэн" value="' + av('position') + '"></label>' +
        '<label class="field"><span>Ажилд орсон өдөр</span><input type="date" name="startDate" value="' + (av('startDate') || todayISO()) + '" required></label>' +
        '<label class="field"><span>Бүртгэлийн код</span><input type="text" name="code" autocomplete="off" required value="' + av('code') + '"><small>Хүний нөөцөөс авна' + (DEMO ? ' (демо: PD2026)' : '') + '</small></label>' +
        '<button class="btn" style="width:100%">Бүртгүүлэх</button></form>';
    } else if (m === 'forgot') {
      form = '<form data-form="forgot" novalidate><p>Имэйлээр бүртгүүлсэн бол нууц үг сэргээх холбоос илгээнэ. Утсаар бүртгүүлсэн бол Хүний нөөц нууц үгийг тань шинэчилнэ.</p>' +
        '<label class="field"><span>Имэйл</span><input type="email" name="email" autocomplete="email" required></label>' +
        '<button class="btn" style="width:100%">Холбоос илгээх</button>' +
        '<p style="margin-top:12px"><button type="button" class="link" data-act="mode" data-mode="login">Нэвтрэх рүү буцах</button></p></form>';
    } else {
      form = '<form data-form="login" novalidate>' +
        '<label class="field"><span>Утас эсвэл имэйл</span><input type="text" name="login" autocomplete="username" inputmode="email" required value="' + av('login') + '"></label>' +
        '<label class="field"><span>Нууц үг</span><input type="password" name="password" autocomplete="current-password" required></label>' +
        '<button class="btn" style="width:100%">Нэвтрэх</button>' +
        '<p style="margin-top:10px"><button type="button" class="link" data-act="mode" data-mode="forgot">Нууц үгээ мартсан уу?</button></p></form>';
    }
    return '<div class="auth"><div class="brand">' + lockup() + '<div><h1>Шинэ ажилтны систем</h1><p class="mut">Хөтөлбөр, тайлан, карьерын зам нэг дор.</p></div></div>' +
      (DEMO ? '<p class="note warn" style="margin-bottom:14px">Демо горим: мэдээлэл зөвхөн энэ төхөөрөмжид хадгалагдана.</p>' : '') + hbNote +
      (m !== 'forgot' ? '<div class="seg" role="group" aria-label="Нэвтрэх эсвэл бүртгүүлэх"><button type="button" data-act="mode" data-mode="login" aria-pressed="' + (m === 'login') + '">Нэвтрэх</button><button type="button" data-act="mode" data-mode="register" aria-pressed="' + (m === 'register') + '">Бүртгүүлэх</button></div>' : '<h2 style="margin-bottom:10px">Нууц үг сэргээх</h2>') +
      (S.authErr ? '<div class="err" role="alert">' + esc(S.authErr) + '</div>' : '') + form +
      '<p class="small" style="margin-top:18px"><a href="#/home' + (S.guestUnit ? '/' + esc(S.guestUnit) : '') + '">Бүртгэлгүйгээр хөтөлбөрийг үзэх</a></p></div>';
  }
  function viewRecovery() {
    return '<div class="auth"><div class="brand">' + lockup() + '<h1>Шинэ нууц үг</h1></div>' + (S.authErr ? '<div class="err" role="alert">' + esc(S.authErr) + '</div>' : '') +
      '<form data-form="recovery"><label class="field"><span>Шинэ нууц үг</span><input type="password" name="password" autocomplete="new-password" minlength="6" required></label><button class="btn" style="width:100%">Хадгалах</button></form></div>';
  }

  // ------------------------------------------------------------------ хөтөлбөр
  function chkRow(item, done, editable) {
    return '<label class="chk"><input type="checkbox" data-chk="' + esc(item.id) + '"' + (done[item.id] ? ' checked' : '') + (editable ? '' : ' disabled') + '><span>' + esc(item.text) + '</span></label>';
  }
  function timeline(pr, p) {
    return '<ol class="tl" aria-label="Хөтөлбөрийн явц">' + pr.map(function (s) {
      var pct = Math.round(100 * s.n / s.total);
      return '<li class="' + (s.state === 'done' ? 'done' : s.state === 'now' ? 'now' : '') + '"><b>' + s.name + '</b><small>' + (s.due ? fmt(s.due) + ' хүртэл' : '') + '</small><span class="bar"><i style="width:' + pct + '%"></i></span><small>' + s.n + '/' + s.total + (s.state === 'late' ? ', хоцорсон' : '') + '</small></li>';
    }).join('') + '</ol>';
  }
  function stageBlock(s, p, editable, openKey) {
    var know = s.list.filter(function (i) { return i.kind === 'know'; }); var dos = s.list.filter(function (i) { return i.kind === 'do'; });
    var body = '';
    if (know.length) body += '<div class="sub">Мэдсэн байх</div>' + know.map(function (i) { return chkRow(i, s.done, editable); }).join('');
    if (dos.length) body += '<div class="sub">Хийсэн байх</div>' + dos.map(function (i) { return chkRow(i, s.done, editable); }).join('');
    if (s.report) {
      var k = C.reports[s.report]; var own = p.id === S.me.id;
      var href = '#/report/' + s.report + (own ? '' : '/' + p.id);
      body += '<div class="rep"><div><b>' + k.title + '</b><span class="small mut">' + (s.due ? fmt(s.due) + ' гэхэд' : '') + '</span></div><div class="row">' + reportChip(p.id, s.report, p.start_date) +
        '<a class="' + (own && (!s.rep || s.rep.status === 'draft') ? 'btn' : 'btn2') + '" href="' + href + '">' + (own ? (!s.rep ? 'Бөглөх' : s.rep.status === 'draft' ? 'Үргэлжлүүлэх' : 'Харах') : 'Харах') + '</a></div></div>';
    }
    return '<details class="stage" data-key="' + s.key + '"' + (openKey === s.key ? ' open' : '') + '><summary><h3>' + s.name + '</h3><span class="chip ' + (s.state === 'done' ? 'ok' : s.state === 'late' ? 'bad' : s.state === 'now' ? 'red' : '') + '">' + s.n + '/' + s.total + '</span></summary><div class="stage-body">' + body + '</div></details>';
  }
  function unitCard(u) {
    if (!u) return '<div class="card"><h3>Миний хэлтэс</h3><p class="mut">Хэлтэс сонгоогүй байна. Хүний нөөц оноож өгнө.</p></div>';
    return '<div class="card"><h3>' + esc(u.group === u.name ? u.name : u.group + ': ' + u.name) + '</h3><p>' + esc(u.role) + '</p>' +
      '<dl class="kv"><dt>Тайлагнах</dt><dd>' + esc(u.reports) + '</dd><dt>Албаны удирдлага</dt><dd>' + esc(u.head) + '</dd></dl>' +
      '<div class="sub">Таныг юугаар үнэлэх вэ</div><ul class="dots">' + u.kpi.map(function (k) { return '<li>' + esc(k) + '</li>'; }).join('') + '</ul></div>';
  }

  // ------------------------------------------------------------------ зочин (нэвтрээгүй, QR-ээр орсон)
  function guestShell(r, body) {
    var tabs = [['home', 'Хөтөлбөр'], ['handbook', 'Гарын авлага'], ['career', 'Карьер, ур чадвар']];
    return '<header class="top"><div class="wrap">' + lockup() + '<span class="appname">Шинэ ажилтны систем</span><span class="spacer"></span>' +
      '<a class="btn2" style="min-height:40px;padding:0 14px" href="#/login">Нэвтрэх</a></div></header>' +
      '<nav class="tabs" aria-label="Цэс"><div class="wrap">' + tabs.map(function (t) {
        return '<a href="#/' + t[0] + (t[0] === 'home' && S.guestUnit ? '/' + esc(S.guestUnit) : '') + '"' + (r.view === t[0] ? ' aria-current="page"' : '') + '>' + t[1] + '</a>';
      }).join('') + '</div></nav>' +
      (DEMO ? '<div class="demo"><div class="wrap"><span>Демо горим: мэдээлэл зөвхөн энэ төхөөрөмжид хадгалагдана.</span></div></div>' : '') +
      '<main><div class="wrap">' + body + '</div></main>';
  }
  function viewGuest(unitId) {
    var u = unitOf(unitId); S.guestUnit = u ? u.id : '';
    var items = stageItems(u);
    var li = function (x) { return '<li>' + esc(x.text) + '</li>'; };
    var stages = STAGES.map(function (st, i) {
      var list = items[st.key];
      var know = list.filter(function (x) { return x.kind === 'know'; }); var dos = list.filter(function (x) { return x.kind === 'do'; });
      var body = (know.length ? '<div class="sub">Мэдсэн байх</div><ul class="dots">' + know.map(li).join('') + '</ul>' : '') +
        (dos.length ? '<div class="sub">Хийсэн байх</div><ul class="dots">' + dos.map(li).join('') + '</ul>' : '');
      if (st.report) {
        var k = C.reports[st.report];
        body += '<div class="rep" style="display:block"><b>' + esc(k.title) + ', ' + dayLabel(k.due) + ' гэхэд</b><p class="small mut" style="margin:4px 0 6px">' + esc(k.intro) + '</p>' +
          '<ol class="dots">' + k.questions.map(function (q) { return '<li>' + esc(q.q) + '</li>'; }).join('') + '</ol></div>';
      }
      var when = st.from === st.to ? dayLabel(st.from) : st.from + '–' + dayLabel(st.to);
      return '<details class="stage" data-key="g' + st.key + '"' + (i === 0 ? ' open' : '') + '><summary><h3>' + st.name + '</h3><span class="chip">' + when + '</span></summary><div class="stage-body">' + body + '</div></details>';
    }).join('');
    return '<div class="card"><h1 style="font-size:26px;margin-bottom:6px">Тавтай морил!</h1>' +
      '<p>Эхний 30 хоногт юу мэдэж, юу хийх, хэнд тайлагнахыг хэлтэс тус бүрээр харуулав. Хэлтсээ сонгоод үзээрэй.</p>' +
      '<label class="field" style="margin:10px 0 0"><span>Хэлтэс</span><select data-guest-unit>' + unitOptions(S.guestUnit) + '</select></label>' +
      (u ? '' : '<p class="small mut" style="margin-top:8px">Хэлтэс сонгоогүй үед бүх ажилтанд нийтлэг жагсаалт харагдана.</p>') + '</div>' +
      (u ? unitCard(u) : '') + stages +
      '<div class="card"><h3>Ахицаа тэмдэглэж, тайлангаа илгээх</h3><p>Бүртгүүлбэл жагсаалтаа тэмдэглэж, 7 хоногийн болон жинхлэх тайлангаа удирдлагадаа илгээнэ. Бүртгэлийн кодыг Хүний нөөцөөс авна.</p>' +
      '<div class="row" style="gap:10px;flex-wrap:wrap;margin-top:10px"><a class="btn" href="#/register">Бүртгүүлэх</a><a class="btn2" href="#/login">Нэвтрэх</a></div></div>';
  }
  function viewHome() {
    var p = S.me; var u = unitOf(p.unit); var day = dayIndex(p.start_date); var pr = progress(p);
    var cur = day <= 1 ? 'd1' : day <= 7 ? 'w1' : day <= 30 ? 'm1' : null;
    var firstOpen = (pr.find(function (s) { return s.state === 'now'; }) || pr.find(function (s) { return s.state === 'late'; }) || {}).key || cur;
    var mgr = profileOf(p.manager_id);
    var todo = '';
    var rv = toReview().length; var pend = isHr() ? S.profiles.filter(function (x) { return x.status === 'pending'; }).length : 0;
    if (rv || pend) {
      todo = '<div class="card"><h3>Танд хийх зүйл</h3><ul class="list">' +
        (rv ? '<li class="row between"><span>Үнэлэх тайлан: <b>' + rv + '</b></span><a class="btn2" href="#/' + (team().length ? 'team' : 'hr') + '">Харах</a></li>' : '') +
        (pend ? '<li class="row between"><span>Баталгаажуулах бүртгэл: <b>' + pend + '</b></span><a class="btn2" href="#/hr">Харах</a></li>' : '') + '</ul></div>';
    }
    var hero;
    if (day < 1) hero = '<div class="hero"><span class="mut">Ажилд орох өдөр</span><div class="day" style="font-size:34px">' + fmt(p.start_date) + '</div></div>';
    else if (day <= 30) hero = '<div class="hero"><span class="mut">Хөтөлбөрийн өдөр</span><div class="day">' + day + '<span style="font-size:.45em;color:var(--mut)"> / 30</span></div></div>';
    else hero = '<div class="hero"><span class="mut">Эхний 30 хоногийн хөтөлбөр</span><h2>' + (p.status === 'confirmed' ? 'Дууссан. Та үндсэн ажилтан.' : 'Хугацаа дууссан') + '</h2></div>';
    return todo + '<div class="card">' +
      '<div class="row between" style="align-items:flex-start"><div><h1 style="font-size:26px">Сайн байна уу, ' + esc(firstName(p.full_name)) + '!</h1><p class="mut" style="margin-top:4px">' + esc([p.position, u ? u.name : ''].filter(Boolean).join(', ')) + '</p></div>' + statusChip(p.status) + '</div>' +
      (p.status === 'pending' ? '<p class="note warn" style="margin:10px 0 0">Хүний нөөц бүртгэлийг тань баталгаажуулж, шууд удирдлагыг оноох хүртэл хүлээнэ үү. Энэ хооронд хөтөлбөрөө эхлүүлээрэй.</p>' : '') +
      '<dl class="kv" style="margin:12px 0 14px"><dt>Ажилд орсон</dt><dd>' + fmt(p.start_date) + '</dd><dt>Шууд удирдлага</dt><dd>' + (mgr ? esc(mgr.full_name) : '<span class="mut">Оноогоогүй' + (u ? ' (' + esc(u.reports) + ')' : '') + '</span>') + '</dd>' +
      (p.level ? '<dt>Түвшин</dt><dd><a href="#/career">' + esc(p.level) + ' ' + esc((levelOf(p.level) || {}).mn || '') + '</a></dd>' : '') + '</dl>' +
      hero + timeline(pr, p) + '</div>' +
      pr.map(function (s) { return stageBlock(s, p, true, firstOpen); }).join('') + unitCard(u);
  }

  // ------------------------------------------------------------------ тайлан
  function scorePicker(prefix, values, anchors) {
    return C.skills.map(function (k) {
      var v = values ? Number(values[k.id]) || 0 : 0;
      return '<div class="score"><div class="nm"><span>' + esc(k.name) + '</span><span class="mut small">' + (k.group === 'soft' ? 'Зөөлөн' : 'Мэргэжлийн') + '</span></div>' +
        '<div class="pills" role="radiogroup" aria-label="' + esc(k.name) + '">' + [1, 2, 3, 4, 5].map(function (n) {
          return '<label title="' + esc(C.scale[n]) + '"><input type="radio" name="' + prefix + k.id + '" value="' + n + '"' + (v === n ? ' checked' : '') + '><span>' + n + '</span></label>';
        }).join('') + '</div>' + (anchors ? '<div class="anchor" data-anchor="' + prefix + k.id + '">' + esc(v ? anchorText(k, v) : '1 Анхан … 5 Эксперт') + '</div>' : '') + '</div>';
    }).join('');
  }
  function anchorText(k, v) { var a = k.a[v] || (v === 2 ? k.a[1] + ' → ' + k.a[3] : v === 4 ? k.a[3] + ' → ' + k.a[5] : ''); return v + ' ' + C.scale[v] + ': ' + a; }
  function scoresTable(s) {
    if (!s) return '';
    var pts = sumScores(s); var g = gradeOf(pts);
    return '<ul class="list">' + C.skills.map(function (k) { return '<li class="row between"><span>' + esc(k.name) + '</span><b>' + (s[k.id] || '—') + '</b></li>'; }).join('') +
      '<li class="row between"><span>Нийт</span><b>' + pts + '/35, ' + g.grade + ' (' + g.pct + ')</b></li></ul>';
  }
  function viewReport(kind, uid) {
    var k = C.reports[kind]; if (!k) return notFound();
    var target = uid ? profileOf(uid) : S.me; if (!target || !canSee(target)) return notFound();
    var own = target.id === S.me.id; var r = reportOf(target.id, kind);
    var editable = own && (!r || r.status !== 'reviewed');
    var canReview = !own && r && r.status !== 'draft' && (isHr() || target.manager_id === S.me.id);
    var u = unitOf(target.unit); var items = stageItems(u); var done = doneSet(target.id);
    var stageList = k.stages.reduce(function (a, s) { return a.concat(items[s]); }, []);
    var nDone = stageList.filter(function (i) { return done[i.id]; }).length;
    var missing = stageList.filter(function (i) { return !done[i.id]; });
    var due = target.start_date ? addDays(target.start_date, k.due - 1) : null;
    var head = '<p><a href="' + (own ? '#/home' : '#/person/' + target.id) + '" class="small">← ' + (own ? 'Хөтөлбөр' : esc(target.full_name)) + '</a></p>' +
      '<div class="card"><div class="row between"><h2>' + k.title + '</h2>' + reportChip(target.id, kind, target.start_date) + '</div>' +
      '<p class="mut small" style="margin-top:6px">' + (own ? '' : esc(target.full_name) + ', ') + (due ? 'Хугацаа: ' + fmt(due) + '. ' : '') + esc(k.intro) + '</p>' +
      '<div class="note" style="margin-top:8px">Жагсаалт: <b>' + nDone + '/' + stageList.length + '</b> хийсэн' + (missing.length ? '. Үлдсэн: ' + missing.slice(0, 4).map(function (i) { return esc(i.text); }).join('; ') + (missing.length > 4 ? '…' : '') : '') + '</div></div>';
    var a = (r && r.answers) || {};
    var body = '';
    if (editable) {
      body = '<form class="card" data-form="report" data-kind="' + kind + '">' + k.questions.map(function (q) {
        return '<label class="field"><span>' + esc(q.q) + '</span><textarea name="q_' + q.id + '" ' + (q.hint ? 'placeholder="' + esc(q.hint) + '"' : '') + '>' + esc(a[q.id] || '') + '</textarea></label>';
      }).join('') +
        (k.selfScores ? '<h3 style="margin:8px 0 2px">Өөрийн ур чадварын үнэлгээ</h3><p class="mut small">1 Анхан, 3 Бие даасан, 5 Эксперт. Шударгаар үнэлээрэй: удирдлага тань мөн адил үнэлнэ.</p>' + scorePicker('s_', r && r.self_scores, true) : '') +
        '<div class="row" style="margin-top:14px"><button class="btn2" name="act" value="draft">Ноорог хадгалах</button><button class="btn" name="act" value="submit">Илгээх</button></div>' +
        (r && r.status === 'submitted' ? '<p class="mut small" style="margin-top:8px">Илгээсэн: ' + fmt(r.submitted_at) + '. Үнэлэгдэх хүртэл засаж, дахин илгээж болно.</p>' : '') + '</form>';
    } else if (r && r.status !== 'draft') {
      body = '<div class="card">' + k.questions.map(function (q) { return '<div class="sub">' + esc(q.q) + '</div><p style="white-space:pre-wrap">' + (a[q.id] ? esc(a[q.id]) : '<span class="mut">—</span>') + '</p>'; }).join('') +
        (r.self_scores ? '<div class="sub">Өөрийн үнэлгээ</div>' + scoresTable(r.self_scores) : '') +
        '<p class="mut small" style="margin-top:8px">Илгээсэн: ' + fmt(r.submitted_at) + '</p></div>';
    } else {
      body = '<div class="card"><p class="mut">Тайлан илгээгдээгүй байна.</p></div>';
    }
    var rev = '';
    if (r && r.review) {
      var rv = r.review; var by = profileOf(r.reviewed_by);
      rev = '<div class="card"><h3>Удирдлагын үнэлгээ</h3>' +
        (kind === 'week1' ? '<p>' + '<span class="chip ' + (rv.flag === 'ok' ? 'ok' : 'warn') + '">' + esc((C.reviewChoices.week1.find(function (c) { return c.id === rv.flag; }) || {}).text || '') + '</span></p>' :
          scoresTable(rv.scores) + '<p style="margin-top:8px">Санал: <span class="chip ' + (rv.decision === 'confirm' ? 'ok' : rv.decision === 'end' ? 'bad' : 'warn') + '">' + esc((C.reviewChoices.month1.find(function (c) { return c.id === rv.decision; }) || {}).text || '') + '</span></p>' +
          (rv.kpi ? '<div class="sub">Дараагийн 3 сарын KPI</div><p style="white-space:pre-wrap">' + esc(rv.kpi) + '</p>' : '')) +
        (rv.comment ? '<div class="sub">Сэтгэгдэл</div><p style="white-space:pre-wrap">' + esc(rv.comment) + '</p>' : '') +
        '<p class="mut small">' + (by ? esc(by.full_name) + ', ' : '') + fmt(r.reviewed_at) + '</p></div>';
    }
    var form = '';
    if (canReview) {
      var prev = r.review || {};
      form = '<form class="card" data-form="review" data-id="' + r.id + '" data-kind="' + kind + '"><h3>' + (r.review ? 'Үнэлгээг засах' : 'Үнэлэх') + '</h3>' +
        (kind === 'week1' ?
          '<div class="field"><span>Явц</span>' + C.reviewChoices.week1.map(function (c) { return '<label class="chk"><input type="radio" name="flag" value="' + c.id + '"' + (prev.flag === c.id ? ' checked' : '') + ' required><span>' + c.text + '</span></label>'; }).join('') + '</div>' :
          '<p class="mut small">Ур чадвар бүрийг 1–5 оноогоор үнэлнэ. Нийт оноо 35-аас.</p>' + scorePicker('r_', prev.scores || null, true) +
          '<div class="field" style="margin-top:12px"><span>Жинхлэх санал</span>' + C.reviewChoices.month1.map(function (c) { return '<label class="chk"><input type="radio" name="decision" value="' + c.id + '"' + (prev.decision === c.id ? ' checked' : '') + ' required><span>' + c.text + '</span></label>'; }).join('') + '</div>' +
          '<label class="field"><span>Дараагийн 3 сарын KPI</span><textarea name="kpi">' + esc(prev.kpi || '') + '</textarea></label>') +
        '<label class="field"><span>Сэтгэгдэл</span><textarea name="comment" required>' + esc(prev.comment || '') + '</textarea></label>' +
        '<button class="btn">Үнэлгээ хадгалах</button>' +
        (kind === 'month1' ? '<p class="mut small" style="margin-top:8px">Таны саналыг Хүний нөөц хянаж, Гүйцэтгэх захирал батална.</p>' : '') + '</form>';
    }
    return head + body + rev + form;
  }

  // ------------------------------------------------------------------ баг, хүн
  function personRow(p) {
    var u = unitOf(p.unit); var d = dayIndex(p.start_date);
    return '<a class="person" href="#/person/' + p.id + '"><span class="avatar">' + esc(initial(p.full_name)) + '</span><span><b>' + esc(p.full_name) + '</b><div class="meta">' + esc([u ? u.name : '', p.position].filter(Boolean).join(', ')) + (d >= 1 && d <= 60 ? ', ' + dayLabel(d) : '') + '</div>' +
      '<div class="chips">' + statusChip(p.status) + (d >= 1 ? ' <span class="chip">7 хоног: ' + reportChip(p.id, 'week1', p.start_date).replace(/<[^>]+>/g, '') + '</span>' : '') + (d >= 8 ? ' <span class="chip">Сар: ' + reportChip(p.id, 'month1', p.start_date).replace(/<[^>]+>/g, '') + '</span>' : '') + '</div></span><span aria-hidden="true" class="mut">›</span></a>';
  }
  function viewTeam() {
    var tm = team();
    var rv = S.reports.filter(function (r) { var p = profileOf(r.user_id); return r.status === 'submitted' && p && p.manager_id === S.me.id; });
    return '<h1 style="margin-bottom:12px">Миний баг</h1>' +
      (rv.length ? '<div class="card"><h3>Үнэлэх тайлан</h3><ul class="list">' + rv.map(function (r) { var p = profileOf(r.user_id); return '<li class="row between"><span><b>' + esc(p.full_name) + '</b><br><span class="small mut">' + C.reports[r.kind].title + ', ' + fmt(r.submitted_at) + '</span></span><a class="btn" href="#/report/' + r.kind + '/' + p.id + '">Үнэлэх</a></li>'; }).join('') + '</ul></div>' : '') +
      '<div class="card">' + (tm.length ? tm.map(personRow).join('') : '<p class="mut">Танд харьяалагдах ажилтан одоогоор алга. Хүний нөөц ажилтанд таныг шууд удирдлагаар онооно.</p>') + '</div>';
  }
  function assessForm(p) {
    var y = yearsSince(p.start_date);
    return '<form class="card" data-form="assess" data-id="' + p.id + '"><h3>Ур чадвар, дэвших үнэлгээ</h3><p class="mut small">Ур чадвар 40% + KPI 40% + туршлага 20%. Нийт оноо 90%-иас дээш бол шууд дэвшинэ.</p>' +
      scorePicker('a_', null, true) +
      '<div class="grid2" style="margin-top:12px"><label class="field"><span>KPI-ийн биелэлт, %</span><input type="number" name="kpi" min="0" max="150" step="1" required></label>' +
      '<label class="field"><span>Ажилласан хугацаа</span><select name="years">' + yearsOptions(y) + '</select></label>' +
      '<label class="field"><span>Хугацаа</span><input type="text" name="period" value="' + halfYear() + '"></label>' +
      '<label class="field"><span>Тэмдэглэл</span><input type="text" name="note" placeholder="Хөгжлийн төлөвлөгөө, сургалт"></label></div>' +
      '<div class="result" id="assess-result" aria-live="polite"></div><button class="btn" style="margin-top:12px">Үнэлгээ хадгалах</button></form>';
  }
  function yearsOptions(y) {
    var vals = [0.5, 1.5, 2.5, 4, 6];
    var pick = y < 1 ? 0 : y < 2 ? 1 : y < 3 ? 2 : y < 5 ? 3 : 4;
    return C.experience.map(function (e, i) { return '<option value="' + vals[i] + '"' + (i === pick ? ' selected' : '') + '>' + e.label + ' (' + e.pct + '%)</option>'; }).join('');
  }
  function assessList(uid) {
    var list = S.assessments.filter(function (a) { return a.user_id === uid; });
    if (!list.length) return '<p class="mut">Үнэлгээ хийгдээгүй.</p>';
    return '<ul class="list">' + list.map(function (a) {
      var c = promo(a.scores, a.kpi, Number(a.years));
      return '<li><div class="row between"><b>' + esc(a.period) + '</b><span class="chip ' + (c.total >= 90 ? 'ok' : c.total >= 75 ? 'warn' : c.total >= 65 ? '' : 'bad') + '">' + Number(a.total) + '%</span></div><div class="small mut">Ур чадвар ' + c.pts + '/35 (' + c.skill + '%), KPI ' + Number(a.kpi) + '%, туршлага ' + c.exp + '%. ' + esc(c.decision) + '</div>' + (a.note ? '<div class="small">' + esc(a.note) + '</div>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  function hrEdit(p) {
    var managers = S.profiles.filter(function (x) { return x.id !== p.id && x.status !== 'left' && x.status !== 'pending'; })
      .sort(function (a, b) { var r = { admin: 0, hr: 1, manager: 2, employee: 3 }; return (r[a.role] - r[b.role]) || a.full_name.localeCompare(b.full_name); });
    var m1 = reportOf(p.id, 'month1');
    var dec = m1 && m1.review && m1.review.decision ? (C.reviewChoices.month1.find(function (c) { return c.id === m1.review.decision; }) || {}).text : '';
    return (dec && (p.status === 'probation' || p.status === 'extended') ? '<div class="card"><h3>Жинхлэх шийдвэр</h3><p>Удирдлагын санал: <b>' + esc(dec) + '</b>. Гүйцэтгэх захирал баталсны дараа төлөвийг өөрчилнө.</p><div class="row"><button class="btn" data-act="status" data-id="' + p.id + '" data-status="confirmed">Үндсэн ажилтан болгох</button><button class="btn2" data-act="status" data-id="' + p.id + '" data-status="extended">Туршилт сунгах</button><button class="btn2" data-act="status" data-id="' + p.id + '" data-status="left">Ажлаас гарсан</button></div></div>' : '') +
      '<form class="card" data-form="hredit" data-id="' + p.id + '"><h3>' + (p.status === 'pending' ? 'Бүртгэл баталгаажуулах' : 'Мэдээлэл засах') + '</h3>' +
      '<div class="grid2"><label class="field"><span>Овог нэр</span><input type="text" name="full_name" value="' + esc(p.full_name) + '" required></label>' +
      '<label class="field"><span>Хэлтэс</span><select name="unit">' + unitOptions(p.unit) + '</select></label>' +
      '<label class="field"><span>Албан тушаал</span><input type="text" name="position" value="' + esc(p.position || '') + '"></label>' +
      '<label class="field"><span>Түвшин</span><select name="level"><option value="">—</option>' + C.levels.map(function (l) { return '<option value="' + l.id + '"' + (p.level === l.id ? ' selected' : '') + '>' + l.id + ' ' + l.mn + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>Шууд удирдлага</span><select name="manager_id"><option value="">—</option>' + managers.map(function (x) { return '<option value="' + x.id + '"' + (p.manager_id === x.id ? ' selected' : '') + '>' + esc(x.full_name) + (x.position ? ', ' + esc(x.position) : '') + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>Ажилд орсон өдөр</span><input type="date" name="start_date" value="' + esc(p.start_date || '') + '"></label>' +
      '<label class="field"><span>Төлөв</span><select name="status">' + Object.keys(C.statuses).map(function (s) { var v = p.status === 'pending' && s === 'probation' ? ' selected' : (p.status === s && p.status !== 'pending' ? ' selected' : ''); return '<option value="' + s + '"' + v + '>' + C.statuses[s] + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>Эрх</span><select name="role">' + Object.keys(C.roles).filter(function (r) { return r !== 'admin' || isAdmin(); }).map(function (r) { return '<option value="' + r + '"' + (p.role === r ? ' selected' : '') + '>' + C.roles[r] + '</option>'; }).join('') + '</select></label></div>' +
      '<button class="btn">' + (p.status === 'pending' ? 'Баталгаажуулах' : 'Хадгалах') + '</button></form>' +
      '<form class="card" data-form="hrpass" data-id="' + p.id + '"><h3>Нууц үг шинэчлэх</h3><p class="mut small">Ажилтан нууц үгээ мартсан үед шинэ нууц үг тохируулж өгнө.</p><div class="row"><input type="text" name="password" minlength="6" placeholder="Шинэ нууц үг" style="flex:1;min-width:180px" autocomplete="off"><button class="btn2">Шинэчлэх</button></div></form>';
  }
  function viewPerson(id) {
    var p = profileOf(id); if (!p || !canSee(p)) return notFound();
    if (p.id === S.me.id) { location.hash = '#/home'; return ''; }
    var u = unitOf(p.unit); var pr = progress(p); var mgr = profileOf(p.manager_id);
    var back = isHr() && p.manager_id !== S.me.id ? '#/hr' : '#/team';
    return '<p><a href="' + back + '" class="small">← ' + (back === '#/hr' ? 'Хүний нөөц' : 'Миний баг') + '</a></p>' +
      '<div class="card"><div class="row between" style="align-items:flex-start"><div class="row"><span class="avatar">' + esc(initial(p.full_name)) + '</span><div><h2>' + esc(p.full_name) + '</h2><div class="small mut">' + esc([u ? u.name : '', p.position, p.level].filter(Boolean).join(', ')) + '</div></div></div>' + statusChip(p.status) + '</div>' +
      '<dl class="kv" style="margin-top:12px"><dt>Нэвтрэх нэр</dt><dd>' + esc(p.login || p.email || p.phone || '—') + '</dd><dt>Ажилд орсон</dt><dd>' + fmt(p.start_date) + (dayIndex(p.start_date) >= 1 ? ' (' + dayLabel(dayIndex(p.start_date)) + ')' : '') + '</dd><dt>Шууд удирдлага</dt><dd>' + (mgr ? esc(mgr.full_name) : '—') + '</dd><dt>Эрх</dt><dd>' + esc(C.roles[p.role]) + '</dd></dl>' +
      '<div style="margin-top:14px">' + timeline(pr, p) + '</div></div>' +
      '<div class="card"><h3>Тайлан</h3><ul class="list">' + ['week1', 'month1'].map(function (k) {
        var r = reportOf(p.id, k); var due = p.start_date ? addDays(p.start_date, C.reports[k].due - 1) : null;
        var act = r && r.status === 'submitted' && (isHr() || p.manager_id === S.me.id);
        return '<li class="row between"><span><b>' + C.reports[k].title + '</b><br><span class="small mut">' + (due ? fmt(due) + ' гэхэд' : '') + '</span></span><span class="row">' + reportChip(p.id, k, p.start_date) +
          '<a class="' + (act ? 'btn' : 'btn2') + '" href="#/report/' + k + '/' + p.id + '">' + (act ? 'Үнэлэх' : 'Харах') + '</a></span></li>';
      }).join('') + '</ul></div>' +
      pr.map(function (s) { return stageBlock(s, p, false, null); }).join('') +
      '<div class="card"><h3>Ур чадварын үнэлгээ</h3>' + assessList(p.id) + '</div>' +
      ((isHr() || p.manager_id === S.me.id) ? assessForm(p) : '') + (isHr() && (p.role !== 'admin' || isAdmin()) ? hrEdit(p) : '');
  }

  // ------------------------------------------------------------------ Хүний нөөц
  function hrRows() {
    var f = S.hr; var q = f.q.trim().toLowerCase();
    var list = S.profiles.filter(function (p) {
      return (!f.status || p.status === f.status) && (!f.unit || p.unit === f.unit) &&
        (!q || [p.full_name, p.login, p.position].join(' ').toLowerCase().indexOf(q) >= 0);
    }).sort(function (a, b) { var o = { pending: 0, probation: 1, extended: 2, confirmed: 3, left: 4 }; return (o[a.status] - o[b.status]) || String(b.start_date).localeCompare(String(a.start_date)); });
    if (!list.length) return '<tr><td colspan="6" class="mut">Илэрц алга</td></tr>';
    return list.map(function (p) {
      var u = unitOf(p.unit); var mg = profileOf(p.manager_id); var d = dayIndex(p.start_date);
      return '<tr data-href="#/person/' + p.id + '"><td><b>' + esc(p.full_name) + '</b><div class="small mut">' + esc(p.position || '') + '</div><div class="small mut sm">' + esc([u ? u.name : '', p.level, mg ? 'удирдлага ' + mg.full_name : ''].filter(Boolean).join(', ')) + '</div></td><td class="hs">' + esc(u ? u.name : '—') + '</td><td class="hs">' + esc(p.level || '—') + '</td><td class="hs">' + esc(mg ? mg.full_name : '—') + '</td><td>' + statusChip(p.status) + (d >= 1 && d <= 60 ? '<div class="small mut">' + dayLabel(d) + '</div>' : '') + '<div class="sm" style="margin-top:4px">' + reportChip(p.id, 'week1', p.start_date) + '</div></td><td class="hs">' + reportChip(p.id, 'week1', p.start_date) + ' ' + (d >= 8 ? reportChip(p.id, 'month1', p.start_date) : '') + '</td></tr>';
    }).join('');
  }
  function viewHR() {
    var P = S.profiles; var cnt = function (st) { return P.filter(function (p) { return p.status === st; }).length; };
    var overdue = P.filter(function (p) {
      if (p.status !== 'probation' && p.status !== 'extended') return false;
      return ['week1', 'month1'].some(function (k) { var r = reportOf(p.id, k); var due = addDays(p.start_date, C.reports[k].due - 1); return todayISO() > due && (!r || r.status === 'draft'); });
    }).length;
    var awaiting = S.reports.filter(function (r) { return r.status === 'submitted'; }).length;
    return '<div class="row between" style="margin-bottom:12px"><h1>Хүний нөөц</h1><button class="btn2" data-act="csv">CSV татах</button></div>' +
      '<div class="stats"><div class="stat"><b>' + cnt('pending') + '</b><span>Баталгаажаагүй</span></div><div class="stat"><b>' + (cnt('probation') + cnt('extended')) + '</b><span>Туршилтын хугацаанд</span></div><div class="stat"><b>' + awaiting + '</b><span>Үнэлгээ хүлээж буй тайлан</span></div><div class="stat"><b>' + overdue + '</b><span>Тайлан хоцорсон</span></div></div>' +
      '<div class="card"><div class="grid2" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))"><label class="field"><span>Хайх</span><input type="text" data-filter="q" value="' + esc(S.hr.q) + '" placeholder="Нэр, утас"></label>' +
      '<label class="field"><span>Төлөв</span><select data-filter="status"><option value="">Бүгд</option>' + Object.keys(C.statuses).map(function (s) { return '<option value="' + s + '"' + (S.hr.status === s ? ' selected' : '') + '>' + C.statuses[s] + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>Хэлтэс</span><select data-filter="unit">' + unitOptions(S.hr.unit).replace('Сонгоно уу', 'Бүгд') + '</select></label></div>' +
      '<div class="tablewrap"><table class="t"><thead><tr><th>Ажилтан</th><th class="hs">Хэлтэс</th><th class="hs">Түвшин</th><th class="hs">Удирдлага</th><th>Төлөв</th><th class="hs">Тайлан</th></tr></thead><tbody id="hr-rows">' + hrRows() + '</tbody></table></div></div>' +
      '<form class="card" data-form="code"><h3>Бүртгэлийн код</h3><p class="mut small">Шинэ ажилтан бүртгүүлэхдээ энэ кодыг оруулна. Гаднын хүн бүртгүүлэхээс хамгаална.</p><div class="row"><input type="text" name="code" value="' + esc(S.code == null ? '' : S.code) + '" ' + (isAdmin() ? '' : 'readonly') + ' style="flex:1;min-width:160px">' + (isAdmin() ? '<button class="btn2">Солих</button>' : '') + '</div></form>';
  }
  function exportCsv() {
    var rows = [['Овог нэр', 'Нэвтрэх нэр', 'Хэлтэс', 'Албан тушаал', 'Түвшин', 'Шууд удирдлага', 'Эрх', 'Төлөв', 'Ажилд орсон', '7 хоногийн тайлан', 'Сарын жинхлэх тайлан']];
    var st = function (uid, k) { var r = reportOf(uid, k); return !r ? 'Бөглөөгүй' : r.status === 'draft' ? 'Ноорог' : r.status === 'submitted' ? 'Илгээсэн' : 'Үнэлсэн'; };
    S.profiles.forEach(function (p) { var u = unitOf(p.unit); var m = profileOf(p.manager_id); rows.push([p.full_name, p.login || p.email || p.phone || '', u ? u.name : '', p.position || '', p.level || '', m ? m.full_name : '', C.roles[p.role], C.statuses[p.status], p.start_date || '', st(p.id, 'week1'), st(p.id, 'month1')]); });
    var csv = '﻿' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'pd-ajiltan-' + todayISO() + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ------------------------------------------------------------------ карьер
  function viewCareer(famId) {
    var M = S.me || {}; // нэвтрээгүй зочин бол хоосон
    var myU = unitOf(M.unit || S.guestUnit); var fid = famId && C.families[famId] ? famId : (myU ? myU.family : 'sales'); var F = famOf(fid);
    var myFam = myU ? myU.family : null; var myLv = M.level;
    var last = M.id ? S.assessments.find(function (a) { return a.user_id === M.id; }) : null;
    var mine = '';
    if (myLv) {
      var L = levelOf(myLv); var n = Number(myLv.slice(1)); var next = levelOf('L' + (n + 1)); var mf = famOf(myFam);
      mine = '<div class="card"><div class="sub" style="margin-top:0">Миний байр суурь</div><h2>' + esc(myLv + ' ' + L.mn) + '</h2><p class="mut">' + esc(mf ? mf.titles[myLv] || '' : '') + '</p>' +
        (next ? '<p>Дараагийн шат: <b>' + esc(next.id + ' ' + next.mn) + '</b>' + (mf && mf.titles[next.id] ? ', ' + esc(mf.titles[next.id]) : '') + '</p>' : '') +
        (last ? '<p class="small">Сүүлийн үнэлгээ (' + esc(last.period) + '): <b>' + Number(last.total) + '%</b>. ' + esc(promo(last.scores, last.kpi, Number(last.years)).decision) + '</p>' : '<p class="small mut">Ур чадварын үнэлгээ хийгдээгүй байна.</p>') + '</div>';
    }
    var chips = '<div class="fams" role="group" aria-label="Мэргэжлийн чиглэл">' + Object.keys(C.families).map(function (k) { return '<button type="button" data-act="fam" data-fam="' + k + '" aria-pressed="' + (k === fid) + '">' + esc(C.families[k].name) + '</button>'; }).join('') + '</div>';
    var bandsOrder = ['entry', 'pro', 'mgmt', 'strat']; var html = '';
    bandsOrder.forEach(function (b) {
      var B = C.bands[b]; var lvls = C.levels.filter(function (l) { return l.band === b; });
      html += '<li class="bandhead" aria-hidden="true">' + esc(B.name + ', ' + B.range) + '</li>';
      lvls.forEach(function (l) {
        var title = l.id === 'L10' ? 'Гүйцэтгэх захирал' : (F.titles[l.id] || l.mn);
        var me = myFam === fid && myLv === l.id;
        var growth = l.id === 'L2' ? F.growth.entry : l.id === 'L5' ? F.growth.pro : '';
        html += '<li class="band-' + b + (me ? ' me' : '') + '"><details><summary><span class="lv">' + l.id + '</span><span class="ttl"><b>' + esc(title) + '</b><small>' + esc(l.mn + ', ' + l.en) + (me ? ', та энд' : '') + '</small></span><span class="mut" aria-hidden="true">›</span></summary><div class="lv-body">' +
          '<dl class="kv"><dt>Үндсэн ур чадвар</dt><dd>' + esc(l.core) + '</dd><dt>Зан төлөв</dt><dd>' + esc(l.behavior) + '</dd><dt>Хэмжих үзүүлэлт</dt><dd>' + esc(l.measure) + '</dd><dt>Гол үүрэг</dt><dd>' + esc(l.job) + '</dd><dt>Ур чадварын доод оноо</dt><dd>' + B.min + '/35</dd></dl>' +
          (growth ? '<div class="note" style="margin-top:10px"><b>Дараагийн шат руу шилжихэд:</b> ' + esc(growth) + '</div>' : '') + '</div></details></li>';
      });
    });
    var skills = '<div class="card"><h2>Ур чадварын 7 үзүүлэлт</h2><p class="mut small">Тус бүрийг 1–5 оноогоор үнэлж, нийт 35 оноо. Зөөлөн ур чадвар бүх чиглэлд адил; мэргэжлийн ур чадварыг «' + esc(F.name) + '» чиглэлээр тайлбарлав.</p>' +
      C.skills.map(function (k) {
        var fam = k.group === 'hard' ? F.hard[k.id] : '';
        return '<details class="stage" style="margin:8px 0 0"><summary><h3 style="font-size:16px">' + esc(k.name) + '</h3><span class="chip">' + (k.group === 'soft' ? 'Зөөлөн' : 'Мэргэжлийн') + '</span></summary><div class="stage-body">' +
          (fam ? '<p><b>Энэ чиглэлд:</b> ' + esc(fam) + '</p>' : '') + '<ul class="list">' + [1, 3, 5].map(function (n) { return '<li><b>' + n + ' ' + C.scale[n] + '.</b> ' + esc(k.a[n]) + '</li>'; }).join('') + '</ul></div></details>';
      }).join('') + '</div>';
    var y = yearsSince(M.start_date);
    var calc = '<form class="card" data-form="calc" onsubmit="return false"><h2>Дэвших тооцоолуур</h2><p class="mut small">Нийт оноо = ур чадвар 40% + KPI 40% + туршлага 20%. Ур чадварын хувь = 30 + 2 × оноо (35 оноо = 100%).</p>' +
      scorePicker('c_', last ? last.scores : { lead: 3, comm: 3, solve: 3, team: 3, erp: 3, skill: 3, know: 3 }, false) +
      '<div class="grid2" style="margin-top:12px"><label class="field"><span>KPI-ийн биелэлт, %</span><input type="number" name="kpi" min="0" max="150" value="' + (last ? Number(last.kpi) : 80) + '"></label><label class="field"><span>Ажилласан хугацаа</span><select name="years">' + yearsOptions(y) + '</select></label></div>' +
      '<div class="result" id="calc-result" aria-live="polite"></div></form>';
    var rules = '<div class="card"><h2>Дэвших журам</h2><ol class="dots" style="padding-left:22px"><li>Ажилтан өөрийгөө, шууд удирдлага ажилтныг 7 үзүүлэлтээр үнэлнэ.</li><li>KPI-ийн биелэлт, ажилласан хугацааг нэмж нийт оноо бодно.</li><li>Хүний нөөц хянаж, менежментийн баг хэлэлцэнэ; Гүйцэтгэх захирал батална.</li><li>Шийдвэр бүрт хөгжлийн эсвэл сайжруулах төлөвлөгөө гаргана.</li></ol>' +
      '<div class="grid2" style="margin-top:10px"><div><div class="sub">Шийдвэр</div><ul class="list">' + C.decisions.map(function (d, i) { var hi = i ? C.decisions[i - 1].min - 1 : 100; return '<li class="small"><b>' + (i === 0 ? d.min + '% ба дээш' : i === C.decisions.length - 1 ? C.decisions[i - 1].min + '%-иас доош' : d.min + '–' + hi + '%') + '</b>: ' + esc(d.text) + '</li>'; }).join('') + '</ul></div>' +
      '<div><div class="sub">Туршлагын оноо</div><ul class="list">' + C.experience.map(function (e) { return '<li class="small row between"><span>' + e.label + '</span><b>' + e.pct + '%</b></li>'; }).join('') + '</ul></div></div>' +
      '<div class="sub">Ур чадварын зэрэглэл</div><ul class="list">' + C.grades.filter(function (g) { return g.grade !== 'E'; }).map(function (g, i, arr) { return '<li class="small row between"><span>' + g.min + '–' + (i ? arr[i - 1].min : 35) + ' оноо</span><b>' + g.grade + ', ' + g.pct + '</b></li>'; }).join('') + '</ul></div>';
    return '<h1 style="margin-bottom:6px">Карьер, ур чадвар</h1><p class="mut" style="margin-bottom:14px">10 түвшин, 4 шат. Чиглэл бүрийн албан тушаалын нэр бол санал; Хүний нөөц батална.</p>' + mine + chips +
      '<div class="card"><h2 style="margin-bottom:6px">' + esc(F.name) + '</h2><p class="small mut">KPI: ' + esc(F.kpi.join(', ')) + '</p><ol class="ladder">' + html + '</ol></div>' + skills + calc + rules;
  }
  function readScores(form, prefix) {
    var s = {}; C.skills.forEach(function (k) { var el = form.querySelector('input[name="' + prefix + k.id + '"]:checked'); if (el) s[k.id] = Number(el.value); }); return s;
  }
  function updateCalc(form, prefix, outId) {
    var out = document.getElementById(outId); if (!out) return;
    var s = readScores(form, prefix); var all = C.skills.every(function (k) { return s[k.id]; });
    var kpi = form.querySelector('[name=kpi]').value; var years = Number(form.querySelector('[name=years]').value);
    if (!all || kpi === '') { out.innerHTML = '<span class="mut small" style="grid-column:1/-1">Бүх үзүүлэлт, KPI-г оруулахад нийт оноо гарна.</span>'; return; }
    var c = promo(s, kpi, years); var g = gradeOf(c.pts);
    out.innerHTML = '<span class="big">' + c.total + '%</span><span><b>' + esc(c.decision) + '</b><br><span class="small mut">Ур чадвар ' + c.pts + '/35, ' + g.grade + ' (' + c.skill + '%), KPI ' + c.kpi + '%, туршлага ' + c.exp + '%</span></span>';
  }

  // ------------------------------------------------------------------ миний мэдээлэл
  function viewMe() {
    var p = S.me;
    return '<h1 style="margin-bottom:12px">Миний мэдээлэл</h1>' +
      '<form class="card" data-form="me"><label class="field"><span>Овог нэр</span><input type="text" name="full_name" value="' + esc(p.full_name) + '" required></label>' +
      '<label class="field"><span>Утас</span><input type="tel" name="phone" value="' + esc(p.phone || '') + '"></label>' +
      '<label class="field"><span>Албан тушаал</span><input type="text" name="position" value="' + esc(p.position || '') + '"></label>' +
      '<dl class="kv" style="margin:6px 0 14px"><dt>Нэвтрэх нэр</dt><dd>' + esc(p.login || p.email || '') + '</dd><dt>Хэлтэс</dt><dd>' + esc((unitOf(p.unit) || {}).name || '—') + '</dd><dt>Эрх</dt><dd>' + esc(C.roles[p.role]) + '</dd></dl>' +
      '<button class="btn">Хадгалах</button></form>' +
      '<form class="card" data-form="mypass"><h3>Нууц үг солих</h3><label class="field"><span>Шинэ нууц үг</span><input type="password" name="password" minlength="6" autocomplete="new-password" required></label><button class="btn2">Солих</button></form>' +
      '<div class="card row between"><span class="mut">' + (DEMO ? 'Демо горим' : 'PD Solutions') + '</span><button class="btn2" data-act="logout">Гарах</button></div>' +
      (DEMO ? '<div class="card"><h3>Демо өгөгдөл</h3><p class="mut small">Жишээ ажилтнууд руу 99000001–99000004 утсаар, «demo123» нууц үгээр нэвтэрч ажилтны харагдацыг үзнэ.</p><button class="btn2" data-act="demoreset">Демо өгөгдлийг устгах</button></div>' : '');
  }
  function notFound() { return '<div class="card"><h2>Хуудас олдсонгүй</h2><p><a href="#/home">Хөтөлбөр рүү буцах</a></p></div>'; }

  // ------------------------------------------------------------------ зурах
  var flashTimer;
  function toast(msg, bad) {
    var t = document.querySelector('.toast'); if (t) t.remove();
    t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status'); t.textContent = msg; document.body.appendChild(t);
    clearTimeout(flashTimer); flashTimer = setTimeout(function () { t.remove(); }, bad ? 5000 : 2600);
  }
  // ------------------------------------------------------------------ гарын авлага (зөвхөн нэвтэрсэн ажилтанд)
  // handbook.enc нь AES-GCM-ээр шифрлэгдсэн; түлхүүрийг нэвтэрсэн ажилтанд Supabase (get_handbook_key) өгнө.
  var HB_VER = '20261217';
  var HB = { html: null, loading: null };
  function b64bytes(str) { var bin = atob(str); var a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
  function loadHandbook() {
    if (HB.html) return Promise.resolve(HB.html);
    if (HB.loading) return HB.loading;
    HB.loading = Promise.all([
      api.handbookKey(),
      fetch('handbook.enc?v=' + HB_VER).then(function (r) { if (!r.ok) throw new Error('handbook_file ' + r.status); return r.arrayBuffer(); })
    ]).then(function (x) {
      if (!x[0]) throw new Error('no_key');
      return crypto.subtle.importKey('raw', b64bytes(x[0]), 'AES-GCM', false, ['decrypt']).then(function (k) {
        var buf = new Uint8Array(x[1]);
        return crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, k, buf.slice(12));
      });
    }).then(function (plain) {
      HB.html = new TextDecoder().decode(plain).replace('<head>', '<head><base target="_blank">');
      return HB.html;
    }).catch(function (e) { HB.loading = null; throw e; });
    return HB.loading;
  }
  function viewHandbook() {
    return '<div class="row between" style="gap:10px;flex-wrap:wrap;margin-bottom:6px"><h2 style="margin:0">Шинэ ажилтны гарын авлага</h2>' +
      '<button class="btn2" data-act="hbprint">Хэвлэх</button></div>' +
      '<p class="mut small" style="margin:0 0 14px">Зөвхөн PD Solutions-ийн ажилтанд зориулсан. Гадны хүнд бүү дамжуулаарай.</p>' +
      '<div id="hb-view"><p class="mut">Ачаалж байна…</p></div>';
  }
  function mountHandbook() {
    loadHandbook().then(function (html) {
      var box = document.getElementById('hb-view');
      if (!box || box.querySelector('iframe')) return;
      var f = document.createElement('iframe');
      f.className = 'hb-frame';
      f.title = 'Шинэ ажилтны гарын авлага';
      f.addEventListener('load', function () {
        try {
          var d = f.contentDocument;
          var fit = function () { f.style.height = Math.max(d.documentElement.scrollHeight, d.body.scrollHeight) + 'px'; };
          fit(); setTimeout(fit, 300); setTimeout(fit, 1500);
          if (window.ResizeObserver) new ResizeObserver(fit).observe(d.body);
          d.addEventListener('click', function (e) {
            var a = e.target.closest && e.target.closest('a[href^="#"]');
            if (!a) return;
            e.preventDefault();
            var id = decodeURIComponent(a.getAttribute('href').slice(1));
            var t = id ? d.getElementById(id) : null;
            window.scrollTo(0, t ? f.getBoundingClientRect().top + window.scrollY + t.getBoundingClientRect().top - 70 : 0);
          });
        } catch (err) { f.style.height = '80vh'; }
      });
      f.srcdoc = html;
      box.innerHTML = '';
      box.appendChild(f);
    }).catch(function (e) {
      var box = document.getElementById('hb-view'); if (!box) return;
      var m = String((e && (e.message || e.code)) || e);
      box.innerHTML = '<p class="note warn">' + (/no_key|get_handbook_key|schema cache|PGRST|function/i.test(m)
        ? 'Гарын авлага нээгдсэнгүй: админ Supabase-д гарын авлагын тохиргоог хийгээгүй байна.'
        : 'Гарын авлагыг ачаалж чадсангүй. Интернэтээ шалгаад дахин оролдоно уу.') + '</p>';
    });
  }

  function route() { var h = location.hash.replace(/^#\/?/, ''); var p = h.split('/'); return { view: p[0] || 'home', a: p[1], b: p[2] }; }
  var lastRoute = null; // эхний зурахад details-ийн анхны нээлттэй төлөвийг хадгална
  function render() {
    if (S.loading) { root.innerHTML = '<div class="loading">Ачаалж байна…</div>'; return; }
    if (S.recovery) { root.innerHTML = viewRecovery(); return; }
    var r = route(); var key = location.hash;
    if (!S.uid) {
      // Нэвтрээгүй хүн хөтөлбөр, карьерын хэсгийг шууд үзнэ; бусад хуудас нэвтрэхийг шаардана.
      if (r.view !== 'home' && r.view !== 'career') {
        if (S.authRoute !== key) { S.authRoute = key; S.authMode = r.view === 'register' ? 'register' : 'login'; S.authErr = ''; S.authVals = S.guestUnit ? { unit: S.guestUnit } : null; }
        root.innerHTML = viewAuth(); lastRoute = key; return;
      }
      S.authRoute = null;
    } else if (!S.me) {
      root.innerHTML = '<div class="auth"><div class="brand">' + lockup() + '<h1>Профайл олдсонгүй</h1></div><p class="note warn">Таны бүртгэл үүссэн ч ажилтны мэдээлэл нь алга байна. Хүний нөөцөд хандана уу.</p><p style="margin-top:14px"><button class="btn2" data-act="logout">Гарах</button></p></div>';
      return;
    } else if (r.view === 'login' || r.view === 'register') { history.replaceState(null, '', '#/home'); r = route(); key = location.hash; }
    var keepOpen = key === lastRoute ? Array.prototype.map.call(document.querySelectorAll('details[data-key][open], .ladder details[open]'), function (d) { return d.dataset.key || d.querySelector('.lv').textContent; }) : null;
    var sy = window.scrollY;
    var body;
    if (!S.me) body = r.view === 'career' ? viewCareer(r.a) : viewGuest(r.a);
    else switch (r.view) {
      case 'home': body = viewHome(); break;
      case 'report': body = viewReport(r.a, r.b); break;
      case 'career': body = viewCareer(r.a); break;
      case 'handbook': body = viewHandbook(); break;
      case 'team': body = viewTeam(); break;
      case 'person': body = viewPerson(r.a); break;
      case 'hr': body = isHr() ? viewHR() : notFound(); break;
      case 'me': body = viewMe(); break;
      default: body = notFound();
    }
    root.innerHTML = S.me ? shell(r, body) : guestShell(r, body);
    if (keepOpen) {
      document.querySelectorAll('details[data-key]').forEach(function (d) { d.open = keepOpen.indexOf(d.dataset.key) >= 0; });
      document.querySelectorAll('.ladder details').forEach(function (d) { d.open = keepOpen.indexOf(d.querySelector('.lv').textContent) >= 0; });
      window.scrollTo(0, sy);
    } else window.scrollTo(0, 0);
    lastRoute = key;
    var cf = document.querySelector('[data-form="calc"]'); if (cf) updateCalc(cf, 'c_', 'calc-result');
    var af = document.querySelector('[data-form="assess"]'); if (af) updateCalc(af, 'a_', 'assess-result');
    if (r.view === 'handbook' && S.me) mountHandbook();
    if (r.view === 'hr' && S.code == null) api.getCode().then(function (c) { S.code = c == null ? '' : c; var el = document.querySelector('[data-form="code"] [name=code]'); if (el) el.value = S.code; }).catch(function () {});
  }
  function refresh() { return loadAll().then(render); }
  function busy(form, on) { if (!form) return; Array.prototype.forEach.call(form.querySelectorAll('button'), function (b) { b.disabled = on; }); }

  // ------------------------------------------------------------------ үйлдэл
  document.addEventListener('click', function (e) {
    var sbt = e.target.closest('button[name=act]'); if (sbt && sbt.form) sbt.form.dataset.act = sbt.value;
    var t = e.target.closest('[data-act]');
    if (!t) { var tr = e.target.closest('tr[data-href]'); if (tr) location.hash = tr.dataset.href; return; }
    var act = t.dataset.act;
    if (act === 'mode') {
      var md = t.dataset.mode; var mh = '#/' + md;
      if (md !== 'forgot' && location.hash !== mh) location.hash = mh; // hashchange → render
      else { S.authMode = md; S.authErr = ''; S.authVals = null; render(); }
    }
    else if (act === 'logout') { api.signOut().then(function () { S.uid = null; S.me = null; S.code = null; S.authMode = 'login'; S.authErr = ''; S.authVals = null; location.hash = ''; render(); }); }
    else if (act === 'fam') { location.hash = '#/career/' + t.dataset.fam; }
    else if (act === 'hbprint') { var hf = document.querySelector('.hb-frame'); if (hf && hf.contentWindow) hf.contentWindow.print(); }
    else if (act === 'csv') { exportCsv(); }
    else if (act === 'seed' && api.seed) { api.seed().then(refresh).then(function () { toast('Жишээ ажилтан нэмлээ: «Миний баг», «Хүний нөөц» хэсгийг үзээрэй'); }); }
    else if (act === 'demoreset' && api.reset) { if (window.confirm('Демо өгөгдлийг бүрэн устгах уу?')) { api.reset(); location.hash = ''; location.reload(); } }
    else if (act === 'status') {
      t.disabled = true;
      api.adminUpdate(t.dataset.id, { status: t.dataset.status }).then(refresh).then(function () { toast('Төлөв шинэчлэгдлээ'); }).catch(function (err) { t.disabled = false; toast(human(err), true); });
    }
  });
  document.addEventListener('change', function (e) {
    var c = e.target.closest('input[data-chk]');
    if (c && !c.disabled) {
      var item = c.dataset.chk; var on = c.checked;
      if (on) S.checklist.push({ user_id: S.me.id, item: item, done_at: new Date().toISOString() });
      else S.checklist = S.checklist.filter(function (x) { return !(x.user_id === S.me.id && x.item === item); });
      render();
      api.setCheck(S.me.id, item, on).catch(function (err) { toast(human(err), true); refresh(); });
      return;
    }
    var gu = e.target.closest('select[data-guest-unit]');
    if (gu) { location.hash = '#/home' + (gu.value ? '/' + gu.value : ''); return; }
    var flt = e.target.closest('[data-filter]');
    if (flt && flt.tagName === 'SELECT') { S.hr[flt.dataset.filter] = flt.value; var tb = document.getElementById('hr-rows'); if (tb) tb.innerHTML = hrRows(); return; }
    var calc = e.target.closest('[data-form="calc"]'); if (calc) updateCalc(calc, 'c_', 'calc-result');
    var as = e.target.closest('[data-form="assess"]'); if (as) updateCalc(as, 'a_', 'assess-result');
    if (e.target.matches('.pills input')) {
      var name = e.target.name; var an = document.querySelector('[data-anchor="' + name + '"]');
      var sk = C.skills.find(function (k) { return name.slice(2) === k.id; });
      if (an && sk) an.textContent = anchorText(sk, Number(e.target.value));
    }
  });
  document.addEventListener('input', function (e) {
    var flt = e.target.closest('[data-filter="q"]'); if (flt) { S.hr.q = flt.value; var tb = document.getElementById('hr-rows'); if (tb) tb.innerHTML = hrRows(); return; }
    var calc = e.target.closest('[data-form="calc"]'); if (calc) updateCalc(calc, 'c_', 'calc-result');
    var as = e.target.closest('[data-form="assess"]'); if (as) updateCalc(as, 'a_', 'assess-result');
  });
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-form]'); if (!f) return;
    e.preventDefault();
    var which = f.dataset.form; var v = function (n) { var el = f.querySelector('[name="' + n + '"]'); return el ? el.value.trim() : ''; };
    var fail = function (err) {
      busy(f, false);
      if (['login', 'register', 'forgot', 'recovery'].indexOf(which) >= 0) {
        var vals = {}; Array.prototype.forEach.call(f.elements, function (el) { if (el.name && el.type !== 'password') vals[el.name] = el.value; });
        S.authVals = vals; S.authErr = human(err); render();
        var pw = document.querySelector('form[data-form="' + which + '"] [name=password]'); if (pw) pw.focus();
      } else toast(human(err), true);
    };
    if (which === 'calc') return;
    busy(f, true);
    if (which === 'login') {
      if (!v('login') || !v('password')) return fail(new Error('Утас эсвэл имэйл, нууц үгээ оруулна уу'));
      api.signIn({ login: v('login'), password: f.querySelector('[name=password]').value }).then(function (id) { S.uid = id; S.authErr = ''; return refresh(); }).catch(fail);
    } else if (which === 'register') {
      var pw = f.querySelector('[name=password]').value;
      if (!v('fullName')) return fail(new Error('Овог нэрээ оруулна уу'));
      if (!v('unit')) return fail(new Error('Хэлтсээ сонгоно уу'));
      if (pw.length < 6) return fail(new Error('weak_password'));
      api.signUp({ fullName: v('fullName'), login: v('login'), password: pw, unit: v('unit'), position: v('position'), startDate: v('startDate'), code: v('code') })
        .then(function (id) { S.uid = id; S.authErr = ''; S.authVals = null; S.authMode = 'login'; location.hash = '#/home'; return refresh(); }).then(function () { toast('Тавтай морил!'); }).catch(fail);
    } else if (which === 'forgot') {
      api.resetEmail(v('email')).then(function () { busy(f, false); S.authMode = 'login'; S.authErr = ''; render(); toast('Нууц үг сэргээх холбоос имэйлээр очлоо'); }).catch(fail);
    } else if (which === 'recovery') {
      api.newPassword(f.querySelector('[name=password]').value).then(function () { S.recovery = false; return api.session(); }).then(function (id) { S.uid = id; return refresh(); }).then(function () { toast('Нууц үг шинэчлэгдлээ'); }).catch(fail);
    } else if (which === 'report') {
      var kind = f.dataset.kind; var k = C.reports[kind]; var submit = ((e.submitter && e.submitter.value) || f.dataset.act) === 'submit';
      var answers = {}; k.questions.forEach(function (q) { answers[q.id] = v('q_' + q.id); });
      var self = k.selfScores ? readScores(f, 's_') : null;
      if (submit) {
        if (k.questions.some(function (q) { return !answers[q.id] && q.id !== 'help'; })) return fail(new Error('Бүх асуултад хариулна уу'));
        if (k.selfScores && C.skills.some(function (s) { return !self[s.id]; })) return fail(new Error('Ур чадвар бүрийг 1–5 оноогоор үнэлнэ үү'));
      }
      api.saveReport(kind, answers, self, submit).then(refresh).then(function () { toast(submit ? 'Тайлан илгээгдлээ' : 'Ноорог хадгалагдлаа'); if (submit) location.hash = '#/home'; }).catch(fail);
    } else if (which === 'review') {
      var rk = f.dataset.kind; var review = { comment: v('comment') };
      if (rk === 'week1') { var fl = f.querySelector('[name=flag]:checked'); if (!fl) return fail(new Error('Явцыг сонгоно уу')); review.flag = fl.value; }
      else {
        review.scores = readScores(f, 'r_');
        if (C.skills.some(function (s) { return !review.scores[s.id]; })) return fail(new Error('Ур чадвар бүрийг үнэлнэ үү'));
        var dc = f.querySelector('[name=decision]:checked'); if (!dc) return fail(new Error('Жинхлэх саналаа сонгоно уу'));
        review.decision = dc.value; review.points = sumScores(review.scores); review.grade = gradeOf(review.points).grade; review.kpi = v('kpi');
      }
      if (!review.comment) return fail(new Error('Сэтгэгдэл бичнэ үү'));
      api.reviewReport(f.dataset.id, review).then(refresh).then(function () { toast('Үнэлгээ хадгалагдлаа'); }).catch(fail);
    } else if (which === 'assess') {
      var sc = readScores(f, 'a_');
      if (C.skills.some(function (s) { return !sc[s.id]; }) || v('kpi') === '') return fail(new Error('Бүх үзүүлэлт, KPI-г оруулна уу'));
      api.addAssessment({ user: f.dataset.id, period: v('period') || halfYear(), scores: sc, kpi: Number(v('kpi')), years: Number(v('years')), note: v('note') })
        .then(refresh).then(function () { toast('Үнэлгээ хадгалагдлаа'); }).catch(fail);
    } else if (which === 'hredit') {
      var patch = { full_name: v('full_name'), unit: v('unit'), position: v('position'), level: v('level'), manager_id: v('manager_id'), start_date: v('start_date'), status: v('status'), role: v('role') };
      api.adminUpdate(f.dataset.id, patch).then(refresh).then(function () { toast('Хадгалагдлаа'); }).catch(fail);
    } else if (which === 'hrpass') {
      api.adminSetPassword(f.dataset.id, v('password')).then(function () { busy(f, false); f.reset(); toast('Нууц үг шинэчлэгдлээ. Ажилтанд хэлж өгнө үү.'); }).catch(fail);
    } else if (which === 'code') {
      api.setCode(v('code')).then(function () { S.code = v('code'); busy(f, false); toast('Бүртгэлийн код солигдлоо'); }).catch(fail);
    } else if (which === 'me') {
      api.updateMe({ full_name: v('full_name'), phone: v('phone'), position: v('position') }).then(refresh).then(function () { toast('Хадгалагдлаа'); }).catch(fail);
    } else if (which === 'mypass') {
      api.newPassword(f.querySelector('[name=password]').value).then(function () { busy(f, false); f.reset(); toast('Нууц үг солигдлоо'); }).catch(fail);
    }
  });
  window.addEventListener('hashchange', render);

  // ------------------------------------------------------------------ эхлэх
  api.onRecovery(function () { S.recovery = true; render(); });
  api.session().then(function (id) {
    S.uid = id;
    return id ? loadAll() : null;
  }).catch(function () { S.uid = null; }).then(function () { S.loading = false; render(); });
})();
