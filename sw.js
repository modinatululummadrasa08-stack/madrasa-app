// মদিনাতুল উলুম মাদ্রাসা অ্যাপের service worker
// কাজ: ইনস্টলযোগ্য করা + অফলাইনে অ্যাপ খোলা (app-shell cache) +
// Firebase Cloud Messaging push নোটিফিকেশন দেখানো
// (অ্যাপ বন্ধ থাকলেও ডাটা চালু থাকলে বার্তা এলে জানান আসবে)।
// madrasaOfflineV1 madrasaAuthPersistV4 madrasaPresenceV2
var SHELL_CACHE = 'madrasa-shell-v70';
var SHELL_FILES = ['./', './index.html', './manifest.json', './icon.svg', './prayer-v69.js'];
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
self.addEventListener('fetch', function (event) {
    var request = event.request;
    if (request.method !== 'GET') return; // লেখা/পাঠানো সরাসরি নেটে যাবে
    var url;
    try { url = new URL(request.url); } catch (e) { return; }
    var sameOrigin = url.origin === self.location.origin;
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
