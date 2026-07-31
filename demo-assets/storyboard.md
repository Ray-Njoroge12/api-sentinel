# API Sentinel — Demo Video Storyboard (for Clueso)

No Clueso account/API is connected in this environment, so this script is written to paste
straight into Clueso yourself: upload a short screen recording of the live app (or the
screenshot in this folder) and use this as the voiceover/caption script. Total target length: ~60s.

Live app: https://api-sentinel-2d137c64.base44.app
Repo: https://github.com/Ray-Njoroge12/api-sentinel

| Time | Visual | On-screen text | Voiceover |
|---|---|---|---|
| 0:00–0:07 | Dashboard hero, "API Sentinel" header + tagline | **API Sentinel** | "Every API you depend on changes without warning. API Sentinel watches the changelogs for you — and tells you what actually broke." |
| 0:07–0:16 | Scroll to "Tracked APIs" list (Stripe, GitHub, OpenAI, Slack, Anthropic) | **Track any public API** | "Point it at any public changelog — Stripe, GitHub, OpenAI, Slack, Anthropic, whatever you rely on." |
| 0:16–0:24 | Click "Add API", fill in a new one live (use the same Anthropic flow just captured) | **Add in seconds** | "Adding a new one takes seconds — no scraping scripts, no cron jobs to babysit." |
| 0:24–0:34 | Click "Check", show the "Checking..." state, then the new feed card appearing | **AI reads the diff for you** | "Under the hood, it diffs the changelog and hands it to an LLM to classify the change — is this cosmetic, or is it going to break production?" |
| 0:34–0:48 | Hold on the real "breaking" Anthropic card: red badge, summary, code patch | **Breaking change, caught instantly** | "Here it caught a real one: Claude Opus 5 shipped a breaking change to the thinking parameter. Sentinel flagged it 'breaking', explained exactly what changed, and even drafted the patched code." |
| 0:48–0:56 | Quick pan across the "minor" badges for Slack/OpenAI/GitHub/Stripe | **Severity-ranked, not just logged** | "Everything else that day was just a minor addition — so you only get paged for what matters." |
| 0:56–1:00 | Back to hero / logo | **API Sentinel — built on Base44** | "API Sentinel. Built end-to-end on Base44 for the Dev Build-Off." |

## Notes
- `hero-breaking-change-detected.png` in this folder is a real, unstaged capture: a fresh
  "Anthropic" tracked API was added live, checked, and the AI genuinely classified the actual
  July 24, 2026 Claude Opus 5 release-notes entry as a breaking change — not scripted/faked data.
- If recording live instead of using the screenshot: reload the app once before recording so the
  "Check now" / "Checking..." animation is visible on camera.
- Keep the floating "Made with Base44" badge visible in frame — required attribution, also doubles
  as a subtle nod to the judges.
