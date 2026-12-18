// মদিনাতুল উলুম মাদ্রাসা অ্যাপের service worker
// কাজ: ইনস্টলযোগ্য করা + Firebase Cloud Messaging push নোটিফিকেশন দেখানো
// (অ্যাপ বন্ধ থাকলেও ডাটা চালু থাকলে বার্তা এলে জানান আসবে)।
self.addEventListener('install', function (event) { self.skipWaiting(); });
self.addEventListener('activate', function (event) { event.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (event) {
    // সবসময় নেটওয়ার্ক থেকে টাটকা পেজ; অফলাইনে ব্যর্থ হলে কিছুই নয়
    event.respondWith(fetch(event.request).catch(function () { return new Response('', { status: 504 }); }));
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
