const webpush = require('web-push');

webpush.setVapidDetails(
  process.env.VAPID_MAILTO || 'mailto:test@example.com',
  process.env.VAPID_PUBLIC_KEY,
  process.env.VAPID_PRIVATE_KEY
);

const sendSosPush = async (users, triggeredBy, location, message) => {
  if (!process.env.VAPID_PUBLIC_KEY) {
    console.log('⚠️  VAPID keys not set — skipping push');
    return;
  }

  // Reload users with pushSubscription field (it's select:false)
  const User = require('../models/User');
  const fullUsers = await User.find(
    { _id: { $in: users.map((u) => u._id) } },
    '+pushSubscription'
  );

  const payload = JSON.stringify({
    title: `🆘 SOS — ${triggeredBy.name || triggeredBy.email}`,
    body: message || 'Emergency! Needs help immediately.',
    url: `/contact/${triggeredBy._id}`,
  });

  const results = await Promise.allSettled(
    fullUsers
      .filter((u) => u.pushSubscription)
      .map((u) => webpush.sendNotification(u.pushSubscription, payload))
  );

  const sent = results.filter((r) => r.status === 'fulfilled').length;
  const failed = results.filter((r) => r.status === 'rejected').length;
  console.log(`📲 Push sent: ${sent} ok, ${failed} failed`);
};

module.exports = { sendSosPush };