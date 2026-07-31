# API Sentinel

Built for the **Base44 Dev Build-Off 2026**. API Sentinel watches public API
changelogs (Stripe, GitHub, OpenAI, Slack, or any you add), uses AI to detect
and classify breaking changes, drafts a migration snippet, and pushes an alert
into Discord/Slack the moment something changes — before it silently breaks
your production integration.

> YC's own Fall 2026 Requests for Startups cites this exact problem: over 30%
> of a cited AWS downtime incident traced back to an unnoticed external
> API/package change. This is the software-only slice of that fix.

## Demo

- [Watch the one-minute product demo](demo-assets/api-sentinel-demo.mp4)
- [View a detected breaking change](demo-assets/hero-breaking-change-detected.png)
- [Read the demo storyboard](demo-assets/storyboard.md)

## Base44 backend capabilities used

| Capability | How it's used |
|---|---|
| **Database / Entities** | `TrackedApi` (which APIs to watch) and `ChangeEvent` (detected changes, AI summary, patch, severity) |
| **Backend Functions** | `check-apis` — fetches each changelog, diffs it against the last snapshot, classifies the change, writes the event, and notifies a webhook |
| **AI / LLM** | `base44.integrations.Core.InvokeLLM` classifies severity, summarizes the change in plain English, and drafts an example migration snippet |
| **Realtime Sync** | The dashboard subscribes to `TrackedApi` and `ChangeEvent` for a live feed as changes are detected |
| **Auth** | Base44's built-in app auth protects the dashboard |

## Structure

```
base44/
  entities/
    tracked-api.jsonc     # APIs being watched
    change-event.jsonc    # detected changes, AI analysis
  functions/
    check-apis/entry.ts   # the core detection + classification logic
src/
  App.jsx                 # dashboard: tracked APIs + live change feed
bot/
  poll.mjs                # "the bot" — polls check-apis on an interval
                           # (Base44 functions don't have cron yet, so this
                           # is the missing scheduler piece)
```

## Development

```bash
npm install
npm run dev
```

## Deploying

```bash
npx base44 login
npx base44 deploy
```

## Running the bot / enabling Discord or Slack alerts

1. Create an **Incoming Webhook** in your Discord channel (Channel Settings →
   Integrations → Webhooks) or Slack workspace, and copy the URL.
2. Set it as a secret on the deployed app:
   ```bash
   npx base44 secrets set NOTIFY_WEBHOOK_URL=https://discord.com/api/webhooks/...
   ```
3. Start the poller pointed at your deployed app domain:
   ```bash
   APP_DOMAIN=https://your-app.base44.app node bot/poll.mjs
   ```

Every interval, the bot calls `check-apis`, which fetches each tracked
changelog, and — if anything new appears since the last check — asks the AI to
classify it and write a plain-English summary + migration snippet, saves it as
a `ChangeEvent`, and posts it straight into your Discord/Slack channel.

## Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server |
| `npm run build` | Build for production |
| `base44 deploy` | Deploy backend + hosting |
| `base44 functions deploy` | Deploy just the backend functions |
| `base44 entities push` | Push entity schema changes |
| `node bot/poll.mjs` | Run the polling bot locally |
