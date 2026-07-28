/**
 * API Sentinel poller ("the bot").
 *
 * Base44's backend functions don't yet have built-in cron scheduling, so this
 * tiny script is the missing piece: it calls the deployed `check-apis`
 * function on an interval. Each call fetches the tracked changelogs, has the
 * AI classify anything new, writes a ChangeEvent, and (if NOTIFY_WEBHOOK_URL
 * is configured as a secret on the app) posts the alert straight into a
 * Discord or Slack channel via an incoming webhook.
 *
 * Run it anywhere Node 18+ is available:
 *
 *   APP_DOMAIN=https://your-app.base44.app node bot/poll.mjs
 *
 * Optional:
 *   POLL_INTERVAL_MINUTES=5   (default: 5)
 */

const APP_DOMAIN = process.env.APP_DOMAIN;
const POLL_INTERVAL_MINUTES = Number(process.env.POLL_INTERVAL_MINUTES || 5);

if (!APP_DOMAIN) {
  console.error(
    "Missing APP_DOMAIN. Usage: APP_DOMAIN=https://your-app.base44.app node bot/poll.mjs",
  );
  process.exit(1);
}

async function checkNow() {
  const startedAt = new Date().toISOString();
  try {
    const res = await fetch(`${APP_DOMAIN}/functions/check-apis`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const data = await res.json();
    const changed = (data.results || []).filter((r) => r.change);
    console.log(
      `[${startedAt}] checked ${data.checked} API(s), ${changed.length} new change(s)`,
    );
    for (const r of changed) {
      console.log(`  -> ${r.api}: new change detected (id ${r.change})`);
    }
  } catch (err) {
    console.error(`[${startedAt}] check-apis call failed:`, err.message);
  }
}

console.log(
  `API Sentinel bot started. Polling ${APP_DOMAIN} every ${POLL_INTERVAL_MINUTES} minute(s).`,
);
checkNow();
setInterval(checkNow, POLL_INTERVAL_MINUTES * 60 * 1000);
