// মদিনাতুল উলুম মাদ্রাসা অ্যাপের service worker
// কাজ: ইনস্টলযোগ্য করা + অফলাইনে অ্যাপ খোলা (app-shell cache) +
// Firebase Cloud Messaging push নোটিফিকেশন দেখানো
// (অ্যাপ বন্ধ থাকলেও ডাটা চালু থাকলে বার্তা এলে জানান আসবে)।
// madrasaOfflineV1 madrasaAuthPersistV4 madrasaPresenceV2
var SHELL_CACHE = 'madrasa-shell-v104';
var SHELL_FILES = ['./', './index.html', './manifest.json', './icon.svg', './prayer-v97.js'];
// অ্যাপ চালাতে লাগে এমন বাইরের ফাইল (Tailwind, আইকন, ফন্ট, Firebase SDK):
// একবার নেটে খুললে এগুলো cache হয়ে থাকে, পরে অফলাইনেও অ্যাপ সাজানো দেখায়।
var CDN_HOSTS = ['cdn.tailwindcss.com', 'cdnjs.cloudflare.com', 'www.gstatic.com',
    'fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];
self.addEventListener('install', function (event) {
    event.waitUntil(
        caches.open(SHELL_CACHE).then(function (cache) {
            return Promise.all(SHELL_FILES.map(function (url) {
                return cache.add(url).catch(function () { /* একটা ব্যর্থ হলেও বাকিগুলো থাক */ });
            }));
        }).then(function () { return self.skipWaiting(); })
    );
});
self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (key) {
                if (key.indexOf('madrasa-shell-') === 0 && key !== SHELL_CACHE) return caches.delete(key);
                return null;
            }));
        }).then(function () { return self.clients.claim(); })
    );
});
function cachePut(request, response) {
    if (!response || (response.status !== 200 && response.type !== 'opaque')) return;
    var copy = response.clone();
    caches.open(SHELL_CACHE).then(function (cache) { cache.put(request, copy); }).catch(function () {});
}
// ---------- গ্যালারির HD ভিডিও: টুকরো ফাইল জোড়া দিয়ে সরাসরি স্ট্রিম ----------
// ভিডিওটা vid/ ফোল্ডারে ১ MB করে টুকরো (base64 লেখা) রাখা আছে।
// ফোন ভিডিও চাইলে এখান থেকে আসল MP4-এর মতোই অংশ অংশ করে দেওয়া হয়,
// তাই এক চাপে চালু, টাইমিং, এগানো-পেছানো সব সত্যি কাজ করে।
var MG_VIDEO_PATH = '/vid/hifz-pagri-2026.mp4';
var MG_VIDEO_SIZE = 48523731;
var MG_VIDEO_CHUNK = 1048576;
var MG_VIDEO_COUNT = 47;
var MG_VIDEO_CACHE = 'madrasa-video-v1';
function mgChunkUrl(i) {
    return new URL('vid/hifz-2026-' + (i < 10 ? '0' : '') + i + '.txt', self.location.href).href;
}
function mgFetchChunk(i) {
    var url = mgChunkUrl(i);
    return caches.open(MG_VIDEO_CACHE).then(function (cache) {
        return cache.match(url).then(function (hit) {
            if (hit) return hit.text();
            return fetch(url).then(function (res) {
                if (!res.ok) throw new Error('chunk ' + i);
                var copy = res.clone();
                cache.put(url, copy).catch(function () {});
                return res.text();
            });
        });
    }).then(function (txt) {
        var bin = atob(txt.replace(/\s+/g, ''));
        var bytes = new Uint8Array(bin.length);
        for (var k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
        return bytes;
    });
}
function mgVideoResponse(request) {
    var range = request.headers.get('range');
    var start = 0, end = MG_VIDEO_SIZE - 1, partial = false;
    if (range) {
        var m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
        if (m) {
            partial = true;
            if (m[1] === '' && m[2] !== '') {
                start = Math.max(0, MG_VIDEO_SIZE - parseInt(m[2], 10));
            } else {
                start = parseInt(m[1] || '0', 10);
                if (m[2] !== '') end = Math.min(MG_VIDEO_SIZE - 1, parseInt(m[2], 10));
            }
        }
    }
    if (start > end || start >= MG_VIDEO_SIZE) {
        return Promise.resolve(new Response(null, {
            status: 416,
            headers: { 'Content-Range': 'bytes */' + MG_VIDEO_SIZE }
        }));
    }
    var pos = start;
    var stream = new ReadableStream({
        pull: function (controller) {
            if (pos > end) { controller.close(); return Promise.resolve(); }
            var idx = Math.floor(pos / MG_VIDEO_CHUNK);
            var off = pos - idx * MG_VIDEO_CHUNK;
            return mgFetchChunk(idx).then(function (bytes) {
                var take = Math.min(bytes.length - off, end - pos + 1);
                controller.enqueue(bytes.subarray(off, off + take));
                pos += take;
                if (pos > end) controller.close();
            }).catch(function (err) { controller.error(err); });
        }
    });
    var headers = {
        'Content-Type': 'video/mp4',
        'Accept-Ranges': 'bytes',
        'Content-Length': String(end - start + 1),
        'Cache-Control': 'no-store'
    };
    if (partial) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + MG_VIDEO_SIZE;
    return Promise.resolve(new Response(stream, { status: partial ? 206 : 200, headers: headers }));
}

self.addEventListener('fetch', function (event) {
    var request = event.request;
    if (request.method !== 'GET') return; // লেখা/পাঠানো সরাসরি নেটে যাবে
    var url;
    try { url = new URL(request.url); } catch (e) { return; }
    var sameOrigin = url.origin === self.location.origin;
    if (sameOrigin && url.pathname.endsWith(MG_VIDEO_PATH)) { event.respondWith(mgVideoResponse(request)); return; }
    if (sameOrigin && url.pathname.indexOf('/quran/') !== -1) {
        // কোরআন শরীফের প্যাক: একবার এলে ফোনে জমা থাকবে, অফলাইনেও পড়া যাবে
        event.respondWith(
            caches.open('madrasa-quran-v1').then(function (cache) {
                return cache.match(request, { ignoreSearch: true }).then(function (cached) {
                    if (cached) return cached;
                    return fetch(request).then(function (response) {
                        if (response && response.status === 200) cache.put(request, response.clone());
                        return response;
                    });
                });
            })
        );
        return;
    }
    var isPage = request.mode === 'navigate' ||
        (sameOrigin && (url.pathname.endsWith('/') || url.pathname.endsWith('/index.html')));
    if (isPage) {
        // পেজ: আগে নেট থেকে টাটকা সংস্করণ, নেট না থাকলে cache থেকে
        event.respondWith(
            fetch(request.url, { cache: 'no-store', credentials: 'same-origin' }).then(function (response) {
                cachePut(new URL('./index.html', self.location.href).href, response);
                return response;
            }).catch(function () {
                return caches.match('./index.html', { ignoreSearch: true }).then(function (cached) {
                    return cached || new Response('ইন্টারনেট নেই। একবার নেট চালু করে অ্যাপটা খুলুন, তারপর অফলাইনেও চলবে।',
                        { status: 504, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
                });
            })
        );
        return;
    }
    if (sameOrigin && url.pathname.endsWith('.js')) {
        // নিজের JS ফাইল: আগে নেট থেকে টাটকা, নেট না থাকলে cache থেকে
        event.respondWith(
            fetch(request.url, { cache: 'no-store', credentials: 'same-origin' }).then(function (response) {
                cachePut(request, response);
                return response;
            }).catch(function () {
                return caches.match(request, { ignoreSearch: true }).then(function (cached) {
                    return cached || new Response('', { status: 504 });
                });
            })
        );
        return;
    }
    if (sameOrigin || CDN_HOSTS.indexOf(url.hostname) !== -1) {
        // স্থির ফাইল ও CDN: cache থেকে সঙ্গে সঙ্গে, পিছনে নেট থেকে হালনাগাদ
        event.respondWith(
            caches.match(request, { ignoreSearch: sameOrigin }).then(function (cached) {
                var network = fetch(request).then(function (response) {
                    cachePut(request, response);
                    return response;
                }).catch(function () { return cached; });
                return cached || network;
            })
        );
        return;
    }
    // বাকি সব (Firebase, Worker API ইত্যাদি) আগের মতো সরাসরি নেটে
});
function isChatMuted(chatId) {
    // অ্যাপে mute করা চ্যাটের তালিকা IndexedDB-তে থাকে; mute হলে push দেখানো হয় না
    return new Promise(function (resolve) {
        if (!chatId || !self.indexedDB) { resolve(false); return; }
        try {
            var req = indexedDB.open('madrasa-chat', 1);
            req.onupgradeneeded = function () { req.result.createObjectStore('prefs'); };
            req.onerror = function () { resolve(false); };
            req.onsuccess = function () {
                try {
                    var get = req.result.transaction('prefs', 'readonly').objectStore('prefs').get('muted');
                    get.onsuccess = function () { resolve(Array.isArray(get.result) && get.result.indexOf(chatId) !== -1); };
                    get.onerror = function () { resolve(false); };
                } catch (e) { resolve(false); }
            };
        } catch (e) { resolve(false); }
    });
}
function showChatNotification(data) {
    data = data || {};
    return isChatMuted(data.chatId).then(function (muted) {
        if (muted) return null;
        return showChatNotificationNow(data);
    });
}
function showChatNotificationNow(data) {
    var title = data.title || 'মদিনাতুল উলুম মাদ্রাসা';
    var body = data.body || data.text || 'নতুন বার্তা এসেছে';
    return self.registration.showNotification(title, {
        body: body, icon: 'icon.svg', badge: 'icon.svg', vibrate: [150, 60, 150],
        tag: data.chatId ? 'chat-' + data.chatId : 'madrasa-chat',
        renotify: true,
        data: { url: data.url || './index.html?tab=comm-chat' }
    });
}
try {
    importScripts('https://www.gstatic.com/firebasejs/9.22.0/firebase-app-compat.js');
    importScripts('https://www.gstatic.com/firebasejs/9.22.0/firebase-messaging-compat.js');
    firebase.initializeApp({
        apiKey: "AIzaSyBOHwF3PriNh6bTgK56uk6Lg_1kfakHn8g",
        authDomain: "madrasa-management-app-c68da.firebaseapp.com",
        projectId: "madrasa-management-app-c68da",
        storageBucket: "madrasa-management-app-c68da.firebasestorage.app",
        messagingSenderId: "352012911839",
        appId: "1:352012911839:web:ca1e4312bb63e08b07956a"
    });
    firebase.messaging().onBackgroundMessage(function (payload) {
        var data = (payload && payload.data) || {};
        if (payload && payload.notification) {
            data.title = data.title || payload.notification.title;
            data.body = data.body || payload.notification.body;
        }
        return showChatNotification(data);
    });
} catch (e) {
    // Firebase লোড না হলে সাধারণ push handler
    self.addEventListener('push', function (event) {
        var data = {};
        try { data = event.data ? event.data.json() : {}; } catch (err) { data = { body: event.data ? event.data.text() : '' }; }
        if (data.data) data = data.data;
        event.waitUntil(showChatNotification(data));
    });
}
self.addEventListener('notificationclick', function (event) {
    event.notification.close();
    var url = (event.notification.data && event.notification.data.url) || './index.html?tab=comm-chat';
    event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
        for (var i = 0; i < list.length; i++) { if ('focus' in list[i]) { list[i].navigate(url); return list[i].focus(); } }
        return clients.openWindow(url);
    }));
});
