// নামাজের ওয়াক্ত — করাচি পদ্ধতি (ফজর/এশা ১৮°), হানাফি আসর।
// সেহরির শেষ সময় ফজরের ৬ মিনিট আগে। জায়গা বাছাই দুইভাবে: শুধু জেলা,
// অথবা বিস্তারিত বিভাগ→জেলা→উপজেলা→ইউনিয়ন।
// বাছাই করা জায়গা এই ফোনে মনে থাকে, অ্যাপের উইজেটেও সেই জায়গা পাঠানো হয়।
(function () {
    'use strict';
    var PLACE_KEY = 'madrasaPrayerPlaceV1';
    var AUTO_ASK_KEY = 'madrasaPrayerAutoAskedV1';
    var AUTO_STATE_KEY = 'madrasaPrayerAutoStateV1';
    var NOTIFY_KEY = 'madrasaPrayerNotifyV1';
    var DEFAULT_PLACE = { name: 'বাঁশখালী', sub: 'চট্টগ্রাম', lat: 22.05, lng: 91.92 };
    var BN_DIGITS = '০১২৩৪৫৬৭৮৯';
    var NAMES = ['ফজর', 'যোহর', 'আসর', 'মাগরিব', 'এশা'];
    var NAMES_GEN = ['ফজরের', 'যোহরের', 'আসরের', 'মাগরিবের', 'এশার'];
    var MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
    var DAYS = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];

    function bn(s) {
        return String(s).replace(/[0-9]/g, function (d) { return BN_DIGITS[+d]; });
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function getPlace() {
        try {
            var p = JSON.parse(localStorage.getItem(PLACE_KEY) || 'null');
            if (p && isFinite(p.lat) && isFinite(p.lng) && p.name) return p;
        } catch (e) {}
        return DEFAULT_PLACE;
    }
    function setPlace(p) {
        try { localStorage.setItem(PLACE_KEY, JSON.stringify(p)); } catch (e) {}
        // নতুন অ্যান্ড্রয়েড অ্যাপে থাকলে উইজেটেও একই জায়গা পাঠিয়ে দাও,
        // যাতে পেজ, হোম আর উইজেটে একই সময় দেখায়।
        try {
            if (window.MadrasaNative && MadrasaNative.setPrayerPlace) {
                MadrasaNative.setPrayerPlace(p.name, p.sub || '', p.lat, p.lng);
            }
        } catch (e) {}
    }


    function getNotify() {
        try {
            var v = JSON.parse(localStorage.getItem(NOTIFY_KEY) || 'null');
            if (Array.isArray(v) && v.length === 5) return v.map(function (x) { return !!x; });
        } catch (e) {}
        return [true, true, true, true, true];
    }
    function sendNotify() {
        try {
            if (window.MadrasaNative && MadrasaNative.setPrayerNotifications) {
                MadrasaNative.setPrayerNotifications(getNotify().map(function (x) { return x ? '1' : '0'; }).join(','));
            }
        } catch (e) {}
    }
    window.prayerToggleNotify = function (i, on) {
        var v = getNotify(); v[i] = !!on;
        try { localStorage.setItem(NOTIFY_KEY, JSON.stringify(v)); } catch (e) {}
        sendNotify();
    };

    // ---------- সূর্যের হিসাব (উইজেটের PrayerCalc-এর হুবহু একই হিসাব) ----------
    function fix(a, n) { var r = a % n; return r < 0 ? r + n : r; }
    function dsin(d) { return Math.sin(d * Math.PI / 180); }
    function dcos(d) { return Math.cos(d * Math.PI / 180); }
    function dtan(d) { return Math.tan(d * Math.PI / 180); }
    function sunPosition(jd) {
        var d = jd - 2451545.0;
        var g = fix(357.529 + 0.98560028 * d, 360);
        var q = fix(280.459 + 0.98564736 * d, 360);
        var l = fix(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g), 360);
        var e = 23.439 - 0.00000036 * d;
        var ra = fix(Math.atan2(dcos(e) * dsin(l), dcos(l)) * 180 / Math.PI / 15, 24);
        var decl = Math.asin(dsin(e) * dsin(l)) * 180 / Math.PI;
        return [decl, q / 15 - ra];
    }
    function computeRaw(y, m, d, lat, lng) {
        var yy = y, mm = m;
        if (mm <= 2) { yy -= 1; mm += 12; }
        var a = Math.floor(yy / 100), b = 2 - a + Math.floor(a / 4);
        var jd = Math.floor(365.25 * (yy + 4716)) + Math.floor(30.6001 * (mm + 1)) + d + b - 1524.5 - lng / 360;
        function midday(t) { return fix(12 - sunPosition(jd + t)[1], 24); }
        function angleTime(angle, t, ccw) {
            var decl = sunPosition(jd + t)[0];
            var noon = midday(t);
            var cosv = (-dsin(angle) - dsin(decl) * dsin(lat)) / (dcos(decl) * dcos(lat));
            var v = Math.acos(Math.max(-1, Math.min(1, cosv))) * 180 / Math.PI / 15;
            return ccw ? noon - v : noon + v;
        }
        function asrTime(t) {
            var decl = sunPosition(jd + t)[0];
            var angle = -Math.atan(1 / (2 + dtan(Math.abs(lat - decl)))) * 180 / Math.PI;
            return angleTime(angle, t, false);
        }
        var times = [5, 6, 12, 13, 18, 18];
        for (var iter = 0; iter < 2; iter++) {
            var t = times.map(function (x) { return x / 24; });
            times = [
                angleTime(18, t[0], true),
                angleTime(0.833, t[1], true),
                midday(t[2]),
                asrTime(t[3]),
                angleTime(0.833, t[4], false),
                angleTime(18, t[5], false)
            ];
        }
        var adj = 6 - lng / 15;
        return times.map(function (x) { return fix(x + adj, 24) * 60; });
    }
    function computeDay(date, lat, lng) {
        var t = computeRaw(date.getFullYear(), date.getMonth() + 1, date.getDate(), lat, lng);
        var tomorrow = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
        var nt = computeRaw(tomorrow.getFullYear(), tomorrow.getMonth() + 1, tomorrow.getDate(), lat, lng);
        var day = {
            fajr: Math.round(t[0] + 1),
            sunrise: Math.round(t[1]),
            dhuhr: Math.round(t[2] + 2),
            asr: Math.round(t[3]),
            maghrib: Math.round(t[4]),
            isha: Math.round(t[5]),
            nextFajr: Math.round(nt[0] + 1)
        };
        day.sehriEnd = day.fajr - 6;
        day.ishraq = day.sunrise + 15;
        day.chashtStart = day.sunrise + 80;
        day.chashtEnd = day.dhuhr - 7;
        // তাহাজ্জুদ: রাতের শেষ তৃতীয়াংশের শুরু
        var night = (day.nextFajr + 1440) - day.maghrib;
        day.tahajjud = Math.round(day.maghrib + night * 2 / 3);
        return day;
    }

    function periodWord(min) {
        var h = Math.floor(((min % 1440) + 1440) % 1440 / 60);
        if (h < 4) return 'রাত';
        if (h < 6) return 'ভোর';
        if (h < 11) return 'সকাল';
        if (h < 15) return 'দুপুর';
        if (h < 17) return 'বিকাল';
        if (h < 18) return 'সন্ধ্যা';
        return 'রাত';
    }
    function bnTime(min, withPeriod) {
        var mm = ((min % 1440) + 1440) % 1440;
        var h = Math.floor(mm / 60), m = mm % 60;
        var h12 = h % 12; if (h12 === 0) h12 = 12;
        var s = bn(h12 + ':' + (m < 10 ? '0' : '') + m);
        return withPeriod ? periodWord(min) + ' ' + s : s;
    }
    function bnRemaining(minutes) {
        if (minutes < 0) minutes = 0;
        var h = Math.floor(minutes / 60), m = minutes % 60;
        if (h === 0) return bn(m) + ' মিনিট';
        if (m === 0) return bn(h) + ' ঘণ্টা';
        return bn(h) + ' ঘণ্টা ' + bn(m) + ' মিনিট';
    }

    // চলতি ও পরের ওয়াক্ত। চলতি নাম নামাজের পেজের সংজ্ঞা অনুযায়ীই:
    // চাশত শেষ যোহরের ৭ মিনিট আগে, তারপর যোহর পর্যন্ত নিষিদ্ধ সময়;
    // তাহাজ্জুদ রাতের শেষ তৃতীয়াংশ থেকে, তার আগে এশাই চলতি।
    function state(day, nowMin, prevDay) {
        var s = {};
        if (nowMin < day.fajr) {
            var tahStart = prevDay ? prevDay.tahajjud - 1440 : day.tahajjud - 1440;
            s.current = nowMin < tahStart ? 'এশা' : 'তাহাজ্জুদ';
            // তাহাজ্জুদ এশার ওয়াক্তের মধ্যেই শামিল, তাই এশাই চিহ্নিত
            s.highlight = 4; s.nextIdx = 0; s.nextAt = day.fajr;
        } else if (nowMin < day.sunrise) {
            s.current = 'ফজর'; s.highlight = 0; s.nextIdx = 1; s.nextAt = day.dhuhr;
        } else if (nowMin < day.dhuhr) {
            s.current = nowMin < day.ishraq ? 'নিষিদ্ধ সময়'
                : (nowMin < day.chashtStart ? 'ইশরাক'
                : (nowMin < day.chashtEnd ? 'চাশত' : 'নিষিদ্ধ সময়'));
            s.highlight = -1; s.nextIdx = 1; s.nextAt = day.dhuhr;
        } else if (nowMin < day.asr) {
            s.current = 'যোহর'; s.highlight = 1; s.nextIdx = 2; s.nextAt = day.asr;
        } else if (nowMin < day.maghrib) {
            s.current = 'আসর'; s.highlight = 2; s.nextIdx = 3; s.nextAt = day.maghrib;
        } else if (nowMin < day.isha) {
            s.current = 'মাগরিব'; s.highlight = 3; s.nextIdx = 4; s.nextAt = day.isha;
        } else {
            s.current = nowMin < day.tahajjud ? 'এশা' : 'তাহাজ্জুদ';
            s.highlight = 4; s.nextIdx = 0; s.nextAt = day.nextFajr + 1440;
        }
        s.remaining = s.nextAt - nowMin;
        return s;
    }

    function nowInfo() {
        var place = getPlace();
        var now = new Date();
        var day = computeDay(now, place.lat, place.lng);
        var prev = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        var prevDay = computeDay(prev, place.lat, place.lng);
        var nowMin = now.getHours() * 60 + now.getMinutes();
        return { place: place, now: now, day: day, prevDay: prevDay, st: state(day, nowMin, prevDay), nowMin: nowMin };
    }
    function dateLine(now) {
        var eng = DAYS[now.getDay()] + ', ' + bn(now.getDate()) + ' ' + MONTHS[now.getMonth()] + ' ' + bn(now.getFullYear()) + ' ইংরেজী';
        var hijriEl = document.getElementById('bannerHijri');
        var hijri = hijriEl && hijriEl.textContent ? hijriEl.textContent.replace(/হিজরি/g, 'হিজরী') : '';
        return hijri ? eng + '  ·  ' + hijri : eng;
    }

    // ---------- সাজ ----------
    function injectCss() {
        if (document.getElementById('prayerCss')) return;
        var st = document.createElement('style');
        st.id = 'prayerCss';
        st.textContent = [
            '.pr-card{background:linear-gradient(145deg,var(--th-card2),var(--th-card3));border:1px solid rgba(var(--th-light-rgb),.25);border-radius:1.1rem;padding:1rem 1.1rem;color:var(--th-text);box-shadow:0 8px 24px rgba(0,0,0,.30)}',
            '.pr-home{cursor:pointer}',
            '.pr-home-top{display:flex;justify-content:space-between;align-items:center;gap:.6rem;flex-wrap:wrap}',
            '.pr-home-title{font-weight:700;font-size:1.12rem;color:var(--th-text-strong)}',
            '.pr-place{color:var(--th-muted);font-size:.92rem}',
            '.pr-next{color:#f5c542;font-weight:700;font-size:1.12rem}',
            '.pr-remain{color:var(--th-text2);font-size:.95rem}',
            '.pr-row5{display:grid;grid-template-columns:repeat(5,1fr);gap:.45rem;margin-top:.8rem}',
            '.pr-cell{text-align:center;background:rgba(var(--th-accent-rgb),.14);border:1px solid rgba(var(--th-light-rgb),.20);border-radius:.8rem;padding:.55rem .15rem}',
            '.pr-cell .n{font-size:.95rem;color:var(--th-text2)}',
            '.pr-cell .t{font-weight:700;font-size:1.08rem;color:var(--th-text-strong)}',
            '.pr-cell.on{background:rgba(22,163,74,.35);border-color:#22c55e}',
            '.pr-cell.on .n,.pr-cell.on .t{color:#fff}',
            '.pr-page{max-width:640px;margin:0 auto;display:flex;flex-direction:column;gap:.7rem}',
            '.pr-head{text-align:center;padding:.4rem 0 .2rem}',
            '.pr-head h2{font-size:1.7rem;font-weight:800;color:var(--th-text-strong);margin:0}',
            '.pr-head .pl{color:#f5c542;font-size:1.15rem;font-weight:700;margin-top:.15rem}',
            '.pr-head .dt{color:var(--th-muted);margin-top:.2rem}',
            '.pr-nextcard{text-align:center;border:1.5px solid #f5c542;border-radius:1.1rem;padding:1rem;background:linear-gradient(145deg,var(--th-card2),var(--th-card3));color:var(--th-text)}',
            '.pr-nextcard .lb{color:var(--th-muted)}',
            '.pr-nextcard .big{color:#f5c542;font-weight:800;font-size:1.65rem;line-height:1.5}',
            '.pr-line{display:flex;justify-content:space-between;align-items:center;gap:.6rem;background:linear-gradient(145deg,var(--th-card2),var(--th-card3));border:1px solid rgba(var(--th-light-rgb),.20);border-radius:.9rem;padding:.8rem 1.05rem;color:var(--th-text)}',
            '.pr-line .n{font-size:1.12rem}',
            '.pr-line .t{font-weight:700;font-size:1.12rem;color:var(--th-text-strong)}',
            '.pr-line.on{background:rgba(22,163,74,.38);border-color:#22c55e;color:#fff}',
            '.pr-line.on .t{color:#f5c542}',
            '.pr-line .cur{color:#86efac;font-size:.92rem}',
            '.pr-two{display:grid;grid-template-columns:1fr 1fr;gap:.7rem}',
            '.pr-mini{text-align:center;border:1.5px solid #f5c542;border-radius:1rem;padding:.85rem .4rem;background:linear-gradient(145deg,var(--th-card2),var(--th-card3));color:var(--th-text)}',
            '.pr-mini .lb{color:var(--th-muted)}',
            '.pr-mini .big{color:#f5c542;font-weight:800;font-size:1.35rem}',
            '.pr-forbid{text-align:center;border:1.5px solid rgba(248,113,113,.8);border-radius:1rem;padding:.85rem .6rem;background:rgba(127,29,29,.35);color:var(--th-text)}',
            '.pr-forbid .lb{color:#f87171;font-weight:800;font-size:1.1rem}',
            '.pr-btn{background:var(--th-accent);color:#fff;font-weight:700;border:none;border-radius:.9rem;padding:.8rem 1.2rem;font-size:1.05rem;cursor:pointer;width:100%}',
            '.pr-btn2{background:rgba(var(--th-accent-rgb),.18);color:var(--th-text-strong);font-weight:700;border:1px solid rgba(var(--th-light-rgb),.4);border-radius:.9rem;padding:.7rem 1rem;font-size:1rem;cursor:pointer;width:100%}',
            '.pr-field{margin-bottom:.7rem}',
            '.pr-field label{display:block;font-weight:700;margin-bottom:.3rem;color:var(--th-text-strong)}',
            '.pr-field select,.pr-field input{width:100%;border-radius:.8rem;padding:.7rem .8rem;font-size:1.02rem}',
            '.pr-result{display:block;width:100%;text-align:left;background:rgba(var(--th-accent-rgb),.14);border:1px solid rgba(var(--th-light-rgb),.25);border-radius:.8rem;padding:.65rem .85rem;margin-bottom:.45rem;color:var(--th-text);cursor:pointer;font-size:1rem}',
            '.pr-note{color:var(--th-muted);font-size:.9rem;text-align:center}',
            '.pr-modes{display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-bottom:.8rem}',
            '.pr-mode{background:rgba(var(--th-accent-rgb),.14);color:var(--th-text-strong);font-weight:700;border:1px solid rgba(var(--th-light-rgb),.4);border-radius:.9rem;padding:.7rem .4rem;font-size:1rem;cursor:pointer}',
            '.pr-mode.on{background:var(--th-accent);color:#fff;border-color:var(--th-accent)}'
        ].join('\n');
        document.head.appendChild(st);
    }


    // ব্যানারের বোতামে চলতি ওয়াক্ত ও তার সময়
    function bannerRange(info) {
        var day = info.day, nowMin = info.nowMin;
        if (nowMin < day.fajr) {
            var y = new Date(info.now.getFullYear(), info.now.getMonth(), info.now.getDate() - 1);
            var yd = computeDay(y, info.place.lat, info.place.lng);
            if (nowMin >= yd.tahajjud - 1440) return ['এখন তাহাজ্জুদের ওয়াক্ত চলছে', yd.tahajjud - 1440, day.fajr];
            return ['এখন এশার ওয়াক্ত চলছে', yd.isha - 1440, yd.tahajjud - 1440];
        }
        if (nowMin < day.sunrise) return ['এখন ফজরের ওয়াক্ত চলছে', day.fajr, day.sunrise];
        if (nowMin < day.ishraq) return ['এখন নিষিদ্ধ সময় চলছে', day.sunrise, day.ishraq];
        if (nowMin < day.chashtStart) return ['এখন ইশরাকের ওয়াক্ত চলছে', day.ishraq, day.chashtStart];
        if (nowMin < day.chashtEnd) return ['এখন চাশতের ওয়াক্ত চলছে', day.chashtStart, day.chashtEnd];
        if (nowMin < day.dhuhr) return ['এখন নিষিদ্ধ সময় চলছে', day.chashtEnd, day.dhuhr];
        if (nowMin < day.asr) return ['এখন যোহরের ওয়াক্ত চলছে', day.dhuhr, day.asr];
        if (nowMin < day.maghrib) return ['এখন আসরের ওয়াক্ত চলছে', day.asr, day.maghrib];
        if (nowMin < day.isha) return ['এখন মাগরিবের ওয়াক্ত চলছে', day.maghrib, day.isha];
        if (nowMin < day.tahajjud) return ['এখন এশার ওয়াক্ত চলছে', day.isha, day.tahajjud];
        return ['এখন তাহাজ্জুদের ওয়াক্ত চলছে', day.tahajjud, day.nextFajr + 1440];
    }
    function renderBannerBtn() {
        var main = document.getElementById('bannerPrayerMain');
        var time = document.getElementById('bannerPrayerTime');
        if (!main || !time) return;
        var r = bannerRange(nowInfo());
        main.textContent = r[0];
        time.textContent = bnTime(r[1], true) + ' থেকে ' + bnTime(r[2], true) + ' পর্যন্ত';
        var btn = document.getElementById('bannerPrayerBtn');
        if (btn) btn.setAttribute('aria-label', r[0] + ', ' + time.textContent + ', বিস্তারিত দেখুন');
    }

    // ---------- হোমের অংশ (শুধু ব্যানারের বোতাম) ----------
    function renderHome() {
        renderBannerBtn();
    }

    // ---------- নামাজের পেজ ----------
    function line(name, time, on, cur) {
        return '<div class="pr-line' + (on ? ' on' : '') + '"><span class="n">' + name + '</span>' +
            (cur ? '<span class="cur">চলতি ওয়াক্ত</span>' : '') +
            '<span class="t">' + time + '</span></div>';
    }
    function renderPage() {
        var box = document.getElementById('prayerPageBody');
        if (!box) return;
        injectCss();
        var info = nowInfo(), day = info.day, st = info.st;
        var cur = st.current;
        box.innerHTML =
            '<div class="pr-page">' +
            '<div class="pr-head"><h2>নামাজের ওয়াক্ত</h2>' +
            '<div class="pl">' + esc(info.place.name) + (info.place.sub ? ', ' + esc(info.place.sub) : '') + '</div>' +
            '<div class="dt">' + (info.place.auto ? '📍 অটোমেটিক চেনা জায়গা' : (info.place.manual ? (info.place.mode === 'district' ? 'নিজে বাছাই করা জেলা' : 'নিজে বাছাই করা জায়গা') : '📍 অটোমেটিক জায়গা চেনা চালু হচ্ছে')) + '</div>' +
            '<div class="dt">' + esc(dateLine(info.now)) + '</div></div>' +
            '<div class="pr-nextcard"><div class="lb">পরের ওয়াক্ত</div>' +
            '<div class="big">' + NAMES[st.nextIdx] + ' · ' + bnTime(st.nextAt, true) + '</div>' +
            '<div>বাকি আছে ' + bnRemaining(st.remaining) + '</div></div>' +
            line('ফজর', bnTime(day.fajr, true), cur === 'ফজর', cur === 'ফজর') +
            line('সূর্যোদয়', bnTime(day.sunrise, true), false, false) +
            line('ইশরাক', bnTime(day.ishraq, true), cur === 'ইশরাক', cur === 'ইশরাক') +
            line('চাশত', bnTime(day.chashtStart, true) + ' – ' + bnTime(day.chashtEnd), cur === 'চাশত', cur === 'চাশত') +
            line('যোহর', bnTime(day.dhuhr, true), cur === 'যোহর', cur === 'যোহর') +
            line('আসর', bnTime(day.asr, true), cur === 'আসর', cur === 'আসর') +
            line('মাগরিব', bnTime(day.maghrib, true), cur === 'মাগরিব', cur === 'মাগরিব') +
            line('এশা', bnTime(day.isha, true), cur === 'এশা' || cur === 'তাহাজ্জুদ', cur === 'এশা') +
            line('তাহাজ্জুদ', bnTime(day.tahajjud, true) + ' থেকে', cur === 'তাহাজ্জুদ', cur === 'তাহাজ্জুদ') +
            line('আউয়াবিন', 'মাগরিবের পর', false, false) +
            '<div class="pr-two">' +
            '<div class="pr-mini"><div class="lb">সেহরির শেষ সময়</div><div class="big">' + bnTime(day.sehriEnd, true) + '</div></div>' +
            '<div class="pr-mini"><div class="lb">ইফতার</div><div class="big">' + bnTime(day.maghrib, true) + '</div></div>' +
            '</div>' +
            '<div class="pr-forbid"><div class="lb">নিষিদ্ধ সময়</div>' +
            '<div>সূর্যোদয় ' + bnTime(day.sunrise) + '–' + bnTime(day.ishraq) +
            ' · দ্বিপ্রহর ' + bnTime(day.dhuhr - 7) + '–' + bnTime(day.dhuhr) +
            ' · সূর্যাস্ত ' + bnTime(day.maghrib - 15) + '–' + bnTime(day.maghrib) + '</div></div>' +
            '<div class="pr-card"><div class="pr-home-title" style="margin-bottom:.5rem">🔔 ওয়াক্ত শুরু হলে নোটিফিকেশন</div>' +
            NAMES.map(function (n, i) {
                return '<label style="display:flex;justify-content:space-between;align-items:center;padding:.45rem 0;font-size:1.05rem"><span>' + n + '</span>' +
                    '<input class="acc-view-keep" type="checkbox" style="width:1.4rem;height:1.4rem" ' + (getNotify()[i] ? 'checked' : '') +
                    ' onchange="prayerToggleNotify(' + i + ',this.checked)"></label>';
            }).join('') +
            '<div style="margin-top:.5rem"><button class="pr-btn2 acc-view-keep" onclick="madrasaPlayBell()">▶ নোটিফিকেশনের শব্দ শুনুন</button></div>' +
            '<div class="pr-note" style="text-align:left">নতুন অ্যাপে ওয়াক্ত শুরু হওয়ার মুহূর্তে দুইবার টুং টুং ঘণ্টার শব্দে নোটিফিকেশন আসবে। শব্দের সব অপশন সেটিংসের "শব্দ" অংশেও আছে।</div></div>' +
            (info.place.manual
                ? '<button class="pr-btn acc-view-keep" onclick="prayerEnableAuto()">📍 অটোমেটিক জায়গা চেনা চালু করুন</button>'
                : '<button class="pr-btn2 acc-view-keep" onclick="prayerEnableAuto()">📍 অটোমেটিক জায়গা আবার চিনুন</button>') +
            '<button class="pr-btn2 acc-view-keep" onclick="prayerOpenPlacePicker()">📍 নিজে জায়গা বাছুন</button>' +
            '<div class="pr-note">করাচি পদ্ধতি, হানাফি আসর অনুযায়ী হিসাব</div>' +
            '</div>';
    }

    // ---------- জায়গা বাছাই ----------
    var placesLoading = null;
    function loadPlaces() {
        if (window.PRAYER_PLACES) return Promise.resolve(window.PRAYER_PLACES);
        if (!placesLoading) {
            placesLoading = new Promise(function (resolve, reject) {
                var sc = document.createElement('script');
                sc.src = 'prayer-places.js';
                sc.onload = function () { resolve(window.PRAYER_PLACES); };
                sc.onerror = reject;
                document.head.appendChild(sc);
            });
        }
        return placesLoading;
    }
    var pick = {};
    function optList(items, sel) {
        return items.map(function (x) {
            return '<option value="' + x[0] + '"' + (String(x[0]) === String(sel) ? ' selected' : '') + '>' + esc(x[1]) + '</option>';
        }).join('');
    }
    function modeToggle() {
        return '<div class="pr-modes">' +
            '<button class="pr-mode acc-view-keep' + (pick.mode === 'district' ? ' on' : '') + '" onclick="prayerPickMode(\'district\')">শুধু জেলা হিসেবে</button>' +
            '<button class="pr-mode acc-view-keep' + (pick.mode === 'detail' ? ' on' : '') + '" onclick="prayerPickMode(\'detail\')">বিস্তারিত জায়গা</button>' +
            '</div>';
    }
    function renderPicker() {
        var box = document.getElementById('prayerPageBody');
        var P = window.PRAYER_PLACES;
        if (!box || !P) return;
        if (pick.mode === 'district') {
            // শুধু জেলা: ৬৪ জেলার তালিকা বিভাগ অনুযায়ী সাজানো,
            // থানা/উপজেলা/ইউনিয়নের কোনো ঘরই এখানে নেই।
            var groups = P.divisions.map(function (dv) {
                var opts = P.districts.filter(function (d) { return d[1] === dv[0]; }).map(function (d) {
                    return '<option value="' + d[0] + '"' + (d[0] === pick.distOnly ? ' selected' : '') + '>' + esc(d[2]) + '</option>';
                }).join('');
                return '<optgroup label="' + esc(dv[1]) + ' বিভাগ">' + opts + '</optgroup>';
            }).join('');
            box.innerHTML =
                '<div class="pr-page">' +
                '<div class="pr-head"><h2>জায়গা বাছাই</h2><div class="dt">শুধু জেলা হিসেবে সিলেক্ট করুন</div></div>' +
                '<div class="pr-card">' + modeToggle() +
                '<div class="pr-field"><label>জেলা</label><select class="acc-view-keep" id="prDistOnly" onchange="prayerPickDistOnly(this.value)">' + groups + '</select></div>' +
                '<div class="pr-note" style="text-align:left;margin-bottom:.7rem">শুধু জেলার নামই দেখাবে, নামাজের সময় জেলার হিসেবেই হবে। থানা বা ইউনিয়ন এখানে কাজ করবে না।</div>' +
                '<button class="pr-btn acc-view-keep" onclick="prayerConfirmDistrict()">এই জেলা ঠিক করুন</button>' +
                '<div style="height:.6rem"></div>' +
                '<button class="pr-btn2 acc-view-keep" onclick="renderPrayerPage()">ফিরে যান</button>' +
                '</div></div>';
            return;
        }
        var divs = P.divisions.map(function (d) { return [d[0], d[1]]; });
        var dists = P.districts.filter(function (d) { return d[1] === pick.div; }).map(function (d) { return [d[0], d[2]]; });
        var upas = P.upazilas.filter(function (u) { return u[1] === pick.dist; }).map(function (u) { return [u[0], u[2]]; });
        var unis = P.unions.filter(function (u) { return u[0] === pick.upa; });
        box.innerHTML =
            '<div class="pr-page">' +
            '<div class="pr-head"><h2>জায়গা বাছাই</h2><div class="dt">বিভাগ → জেলা → উপজেলা/থানা → ইউনিয়ন</div></div>' +
            '<div class="pr-card">' + modeToggle() +
            '<div class="pr-field"><label>জায়গা খুঁজুন</label>' +
            '<input class="acc-view-keep" id="prSearch" type="text" placeholder="উপজেলা বা ইউনিয়নের নাম লিখুন" oninput="prayerSearchPlace(this.value)"></div>' +
            '<div id="prResults"></div>' +
            '<div class="pr-field"><label>বিভাগ</label><select class="acc-view-keep" id="prDiv" onchange="prayerPickDiv(this.value)">' + optList(divs, pick.div) + '</select></div>' +
            '<div class="pr-field"><label>জেলা</label><select class="acc-view-keep" id="prDist" onchange="prayerPickDist(this.value)">' + optList(dists, pick.dist) + '</select></div>' +
            '<div class="pr-field"><label>উপজেলা/থানা</label><select class="acc-view-keep" id="prUpa" onchange="prayerPickUpa(this.value)">' + optList(upas, pick.upa) + '</select></div>' +
            '<div class="pr-field"><label>ইউনিয়ন (না চাইলে উপজেলাই থাকবে)</label><select class="acc-view-keep" id="prUni">' +
            '<option value="">— উপজেলার হিসাবেই থাকুক —</option>' +
            unis.map(function (u, i) { return '<option value="' + i + '">' + esc(u[1]) + '</option>'; }).join('') +
            '</select></div>' +
            '<button class="pr-btn acc-view-keep" onclick="prayerConfirmPlace()">এই জায়গা ঠিক করুন</button>' +
            '<div style="height:.6rem"></div>' +
            '<button class="pr-btn2 acc-view-keep" onclick="renderPrayerPage()">ফিরে যান</button>' +
            '</div></div>';
    }
    function firstOf(list) { return list.length ? list[0][0] : null; }
    window.prayerOpenPlacePicker = function () {
        var box = document.getElementById('prayerPageBody');
        if (box) box.innerHTML = '<div class="pr-page"><div class="pr-card" style="text-align:center">জায়গার তালিকা আসছে...</div></div>';
        loadPlaces().then(function (P) {
            // এখন যেভাবে বাছাই করা আছে সেই মোডেই খুলবে;
            // বিস্তারিতের শুরু চট্টগ্রাম বিভাগ → চট্টগ্রাম জেলা → বাঁশখালী।
            var cur = getPlace();
            pick.mode = cur.mode === 'district' ? 'district' : 'detail';
            pick.distOnly = cur.districtId || 8;
            pick.div = 1;
            pick.dist = 8;
            pick.upa = 70;
            renderPicker();
        }).catch(function () {
            if (box) box.innerHTML = '<div class="pr-page"><div class="pr-card" style="text-align:center">জায়গার তালিকা আসেনি। ইন্টারনেট ঠিক করে আবার চেষ্টা করুন।<div style="height:.6rem"></div><button class="pr-btn2 acc-view-keep" onclick="renderPrayerPage()">ফিরে যান</button></div></div>';
        });
    };
    window.prayerPickDiv = function (v) {
        pick.div = +v;
        var P = window.PRAYER_PLACES;
        pick.dist = firstOf(P.districts.filter(function (d) { return d[1] === pick.div; }));
        pick.upa = firstOf(P.upazilas.filter(function (u) { return u[1] === pick.dist; }));
        renderPicker();
    };
    window.prayerPickDist = function (v) {
        pick.dist = +v;
        var P = window.PRAYER_PLACES;
        pick.upa = firstOf(P.upazilas.filter(function (u) { return u[1] === pick.dist; }));
        renderPicker();
    };
    window.prayerPickUpa = function (v) { pick.upa = +v; renderPicker(); };
    window.prayerPickMode = function (m) { pick.mode = m; renderPicker(); };
    window.prayerPickDistOnly = function (v) { pick.distOnly = +v; };
    window.prayerConfirmDistrict = function () {
        var P = window.PRAYER_PLACES;
        var sel = document.getElementById('prDistOnly');
        var id = sel ? +sel.value : pick.distOnly;
        var dist = P.districts.filter(function (d) { return d[0] === id; })[0];
        if (!dist) return;
        // শুধু জেলা: নাম শুধু জেলার, সময় জেলার কেন্দ্রের স্থানাঙ্কে।
        // আগের থানা/ইউনিয়ন বাছাই এখানে থাকে না, কাজও করে না।
        setPlace({ name: dist[2], sub: '', lat: dist[4], lng: dist[5], manual: true, mode: 'district', districtId: dist[0] });
        renderHome();
        renderPage();
    };
    window.prayerConfirmPlace = function () {
        var P = window.PRAYER_PLACES;
        var upa = P.upazilas.filter(function (u) { return u[0] === pick.upa; })[0];
        var dist = P.districts.filter(function (d) { return d[0] === pick.dist; })[0];
        if (!upa || !dist) return;
        var uniSel = document.getElementById('prUni');
        var place = { name: upa[2], sub: dist[2], lat: upa[4], lng: upa[5], manual: true, mode: 'detail' };
        if (uniSel && uniSel.value !== '') {
            var unis = P.unions.filter(function (u) { return u[0] === pick.upa; });
            var uni = unis[+uniSel.value];
            if (uni) {
                place = {
                    name: uni[1], sub: upa[2] + ', ' + dist[2], manual: true, mode: 'detail',
                    lat: uni[3] != null ? uni[3] : upa[4],
                    lng: uni[4] != null ? uni[4] : upa[5]
                };
            }
        }
        setPlace(place);
        renderHome();
        renderPage();
    };
    window.prayerSearchPlace = function (q) {
        var box = document.getElementById('prResults');
        var P = window.PRAYER_PLACES;
        if (!box || !P) return;
        q = (q || '').trim();
        if (q.length < 2) { box.innerHTML = ''; return; }
        var ql = q.toLowerCase();
        var distById = {}, upaById = {};
        P.districts.forEach(function (d) { distById[d[0]] = d; });
        P.upazilas.forEach(function (u) { upaById[u[0]] = u; });
        var out = [];
        P.upazilas.forEach(function (u) {
            if (out.length >= 12) return;
            if (u[2].indexOf(q) !== -1 || u[3].toLowerCase().indexOf(ql) !== -1) {
                out.push({ name: u[2], sub: distById[u[1]][2], lat: u[4], lng: u[5], label: u[2] + ' উপজেলা, ' + distById[u[1]][2] });
            }
        });
        P.unions.forEach(function (u) {
            if (out.length >= 12) return;
            if (u[1].indexOf(q) !== -1 || u[2].toLowerCase().indexOf(ql) !== -1) {
                var upa = upaById[u[0]];
                if (!upa) return;
                out.push({
                    name: u[1], sub: upa[2] + ', ' + distById[upa[1]][2],
                    lat: u[3] != null ? u[3] : upa[4], lng: u[4] != null ? u[4] : upa[5],
                    label: u[1] + ' ইউনিয়ন, ' + upa[2] + ', ' + distById[upa[1]][2]
                });
            }
        });
        window.__prSearchResults = out;
        box.innerHTML = out.length
            ? out.map(function (r, i) {
                return '<button class="pr-result acc-view-keep" onclick="prayerChooseSearch(' + i + ')">📍 ' + esc(r.label) + '</button>';
            }).join('')
            : '<div class="pr-note" style="text-align:left;margin-bottom:.6rem">এই নামে জায়গা পাওয়া যায়নি</div>';
    };
    window.prayerChooseSearch = function (i) {
        var r = (window.__prSearchResults || [])[i];
        if (!r) return;
        setPlace({ name: r.name, sub: r.sub, lat: r.lat, lng: r.lng, manual: true, mode: 'detail' });
        renderHome();
        renderPage();
    };


    // ---------- অটোমেটিক জায়গা চেনা ----------
    // লোকেশন শুধু এই ফোনেই থাকে, কোথাও পাঠানো হয় না। সবচেয়ে কাছের
    // ইউনিয়ন/উপজেলার নাম দেখানো হয়, সময় ফোনের আসল অবস্থানের হিসেবে।
    function distKm(lat1, lng1, lat2, lng2) {
        var R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLng = (lng2 - lng1) * Math.PI / 180;
        var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 2 * R * Math.asin(Math.sqrt(a));
    }
    function nearestPlace(lat, lng, P) {
        var distById = {}, upaById = {};
        P.districts.forEach(function (d) { distById[d[0]] = d; });
        P.upazilas.forEach(function (u) { upaById[u[0]] = u; });
        var best = null;
        P.unions.forEach(function (u) {
            if (u[3] == null || u[4] == null) return;
            var d = distKm(lat, lng, u[3], u[4]);
            if (!best || d < best.d) {
                var upa = upaById[u[0]];
                if (upa) best = { d: d, name: u[1], sub: upa[2] + ', ' + distById[upa[1]][2] };
            }
        });
        P.upazilas.forEach(function (u) {
            var d = distKm(lat, lng, u[4], u[5]);
            if (!best || d < best.d) best = { d: d, name: u[2], sub: distById[u[1]][2] };
        });
        if (!best || best.d > 80) return { name: 'বর্তমান জায়গা', sub: '', lat: lat, lng: lng, auto: true };
        return { name: best.name, sub: best.sub, lat: lat, lng: lng, auto: true };
    }
    var autoBusy = false, lastAutoAt = 0;
    // অনুমতির সিদ্ধান্ত এই ফোনে মনে থাকে: একবার "অনুমতি দিন" দিলে
    // বারবার বাক্স আসবে না, নিজে নিজেই জায়গা চিনে নেবে। "এখন নয়"
    // দিলে সেদিন আর বাক্স আসবে না।
    function getAutoState() {
        try {
            var s = JSON.parse(localStorage.getItem(AUTO_STATE_KEY) || 'null');
            if (s && (s.choice === 'allowed' || s.choice === 'later')) return s;
        } catch (e) {}
        return null;
    }
    function setAutoState(choice) {
        try {
            localStorage.setItem(AUTO_STATE_KEY, JSON.stringify({ choice: choice, date: new Date().toDateString() }));
            if (choice === 'later') localStorage.setItem(AUTO_ASK_KEY, new Date().toDateString());
            else localStorage.removeItem(AUTO_ASK_KEY);
        } catch (e) {}
    }
    function applyAutoPosition(pos) {
        var lat = pos.coords.latitude, lng = pos.coords.longitude;
        loadPlaces().then(function (P) {
            var place = nearestPlace(lat, lng, P);
            setPlace(place);
            lastAutoAt = Date.now();
            renderHome();
            var tab = document.getElementById('tab-prayer');
            if (tab && !tab.classList.contains('hidden') && !document.getElementById('prDiv')) renderPage();
        }).catch(function () {});
    }
    function detectAutoPlace() {
        if (autoBusy || !navigator.geolocation) return;
        autoBusy = true;
        navigator.geolocation.getCurrentPosition(function (pos) {
            autoBusy = false;
            setAutoState('allowed');
            applyAutoPosition(pos);
        }, function () {
            autoBusy = false;
            // অনুমতি না দিলে আগের জায়গাই থাকবে, কোনো সমস্যা হবে না।
            // সিদ্ধান্ত মনে থাকায় বারবার বাক্স এসে বিরক্ত করবে না;
            // নামাজের পেজ থেকে আবার চালু করা যাবে।
        }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
    }
    function showAutoExplain() {
        if (document.getElementById('prAutoModal')) return;
        injectCss();
        var wrap = document.createElement('div');
        wrap.id = 'prAutoModal';
        wrap.setAttribute('style', 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:1rem');
        wrap.innerHTML =
            '<div class="pr-card" style="max-width:420px;width:100%;text-align:center">' +
            '<div style="font-size:1.25rem;font-weight:800;color:var(--th-text-strong);margin-bottom:.5rem">📍 অটোমেটিক জায়গা চেনা</div>' +
            '<div style="line-height:1.7;margin-bottom:1rem">নামাজের সময় যেন সবসময় আপনার জায়গার হিসেবেই দেখায়, সেজন্য ফোনের লোকেশনের অনুমতি লাগবে। অনুমতি দিলে অ্যাপ নিজেই বুঝে নেবে আপনি কোন জায়গায় আছেন। লোকেশন শুধু এই ফোনেই থাকবে, কোথাও পাঠানো হবে না।</div>' +
            '<button class="pr-btn acc-view-keep" onclick="prayerAutoAllow()">অনুমতি দিন</button>' +
            '<div style="height:.6rem"></div>' +
            '<button class="pr-btn2 acc-view-keep" onclick="prayerAutoLater()">এখন নয়</button>' +
            '</div>';
        document.body.appendChild(wrap);
    }
    function closeAutoExplain() {
        var m = document.getElementById('prAutoModal');
        if (m) m.remove();
    }
    window.prayerAutoAllow = function () {
        closeAutoExplain();
        setAutoState('allowed');
        detectAutoPlace();
    };
    window.prayerAutoLater = function () {
        closeAutoExplain();
        setAutoState('later');
    };
    // নামাজের পেজ থেকে অটোমেটিক চালু করা (নিজে বাছাই করা থাকলেও)
    window.prayerEnableAuto = function () {
        var p = getPlace();
        delete p.manual;
        var st = getAutoState();
        if (st && st.choice === 'allowed' && !p.manual) { detectAutoPlace(); return; }
        try { localStorage.removeItem(AUTO_ASK_KEY); } catch (e) {}
        showAutoExplain();
    };
    function maybeAutoPlace() {
        var place = getPlace();
        if (place.manual) return; // নিজে বাছাই করা থাকলে সেটাই থাকবে
        if (!navigator.geolocation) return;
        var state = getAutoState();
        // একবার অনুমতি দেওয়া থাকলে বাক্স নয়, সরাসরি জায়গা চিনে নেবে
        if (state && state.choice === 'allowed') { detectAutoPlace(); return; }
        // "এখন নয়" দেওয়া থাকলে সেদিন আর বাক্স আসবে না
        if (state && state.choice === 'later' && state.date === new Date().toDateString()) return;
        function ask() {
            var asked = null;
            try { asked = localStorage.getItem(AUTO_ASK_KEY); } catch (e) {}
            if (asked !== new Date().toDateString()) showAutoExplain();
        }
        if (navigator.permissions && navigator.permissions.query) {
            navigator.permissions.query({ name: 'geolocation' }).then(function (st) {
                if (st.state === 'granted') { setAutoState('allowed'); detectAutoPlace(); }
                else if (st.state === 'prompt') ask();
                // denied হলে বিরক্ত করা হবে না, আগের জায়গাই থাকবে
            }).catch(ask);
        } else {
            ask();
        }
    }

    window.renderPrayerHome = renderHome;
    window.renderPrayerPage = renderPage;
    window.__prayerCalc = { computeDay: computeDay, getPlace: getPlace, setPlace: setPlace, nearestPlace: nearestPlace, distKm: distKm, state: state, bannerRange: bannerRange };

    function init() {
        renderHome();
        // অ্যাপ খোলার সময় উইজেটেও বর্তমান জায়গাটা জানিয়ে দাও
        setPlace(getPlace());
        // অটোমেটিক জায়গা চেনা: অনুমতি থাকলে নিজে নিজেই, না থাকলে বাংলায় বুঝিয়ে চাওয়া
        setTimeout(maybeAutoPlace, 1200);
        sendNotify();
        // ওয়াক্ত/তারিখ বদলানোর মুহূর্তেই সাথে সাথে বদলাবে:
        // প্রতি মিনিট শেষ হওয়ার ঠিক পরেই হালনাগাদ, দেরি নয়।
        function tick() {
            renderHome();
            var tab = document.getElementById('tab-prayer');
            if (tab && !tab.classList.contains('hidden') && !document.getElementById('prDiv')) renderPage();
            var now = new Date();
            var wait = 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 200;
            setTimeout(tick, wait);
        }
        var now0 = new Date();
        setTimeout(tick, 60000 - (now0.getSeconds() * 1000 + now0.getMilliseconds()) + 200);
        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'visible') {
                renderHome();
                // অন্য জায়গায় গেলে অ্যাপে ফিরলেই নতুন জায়গা চিনে নেবে
                var pl = getPlace();
                if (!pl.manual && Date.now() - lastAutoAt > 300000) {
                    var ast = getAutoState();
                    if (ast && ast.choice === 'allowed') detectAutoPlace();
                    else if (navigator.permissions && navigator.permissions.query) {
                        navigator.permissions.query({ name: 'geolocation' }).then(function (st) {
                            if (st.state === 'granted') { setAutoState('allowed'); detectAutoPlace(); }
                        }).catch(function () {});
                    }
                }
            }
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
