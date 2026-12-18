// মদিনাতুল উলুম মাদ্রাসা অ্যাপের service worker
// কাজ: ইনস্টলযোগ্য করা + নোটিফিকেশন দেখানো। ফোনের push (অ্যাপ বন্ধ থাকলেও)
// চালু হলে Firebase Cloud Messaging থেকে আসা push এখানেই দেখানো হবে।
self.addEventListener('install', function (event) { self.skipWaiting(); });
self.addEventListener('activate', function (event) { event.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (event) {
    // সবসময় নেটওয়ার্ক থেকে টাটকা পেজ; অফলাইনে ব্যর্থ হলে কিছুই নয়
    event.respondWith(fetch(event.request).catch(function () { return new Response('', { status: 504 }); }));
});
self.addEventListener('push', function (event) {
    var data = {};
    try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data ? event.data.text() : '' }; }
    var title = data.title || (data.notification && data.notification.title) || 'মদিনাতুল উলুম মাদ্রাসা';
    var body = data.body || (data.notification && data.notification.body) || 'নতুন বার্তা এসেছে';
    event.waitUntil(self.registration.showNotification(title, {
        body: body, icon: 'icon.svg', badge: 'icon.svg', vibrate: [150, 60, 150],
        data: { url: data.url || './index.html?tab=comm-chat' }
    }));
});
self.addEventListener('notificationclick', function (event) {
    event.notification.close();
    var url = (event.notification.data && event.notification.data.url) || './index.html?tab=comm-chat';
    event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
        for (var i = 0; i < list.length; i++) { if ('focus' in list[i]) { list[i].navigate(url); return list[i].focus(); } }
        return clients.openWindow(url);
    }));
});
