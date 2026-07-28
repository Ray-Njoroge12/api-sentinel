import { createClientFromRequest } from "npm:@base44/sdk";
import { assertSafeUrl } from "../../shared/url-safety.ts";

// Simple, dependency-free string hash (djb2) so we can detect "did the
// changelog content change" without needing a crypto import.
function hashText(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 33) ^ text.charCodeAt(i);
  }
  return (hash >>> 0).toString(16);
}

// Very small HTML-to-text stripper. We don't need perfect fidelity -
// just enough to give the LLM a readable snippet and to hash content
// consistently between checks.
function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

const SNAPSHOT_CHARS = 6000; // only look at the newest section of the changelog
const FETCH_TIMEOUT_MS = 15000; // don't let one slow/hanging changelog block the whole check

async function fetchChangelogSnapshot(url: string): Promise<string> {
  // Reject unsafe targets (private/internal addresses, non-http schemes)
  // before ever issuing the request - this is what stops the changelog_url
  // field from being used as an SSRF vector. Redirects are followed
  // manually (capped at 3 hops) so each hop is re-validated too - a public
  // URL that redirects to a private address is blocked just the same.
  let currentUrl = (await assertSafeUrl(url)).toString();

  for (let hop = 0; hop < 4; hop++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(currentUrl, {
        headers: {
          "User-Agent": "api-sentinel-bot/1.0 (+https://base44.com)",
          Accept: "text/html,application/xml;q=0.9,*/*;q=0.8",
        },
        signal: controller.signal,
        redirect: "manual",
      });
    } finally {
      clearTimeout(timeout);
    }

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const location = res.headers.get("location");
      if (!location) throw new Error("Redirect with no Location header");
      const nextUrl = new URL(location, currentUrl);
      currentUrl = (await assertSafeUrl(nextUrl.toString())).toString();
      continue;
    }

    if (!res.ok) {
      throw new Error(`Fetch failed: ${res.status} ${res.statusText}`);
    }
    const raw = await res.text();
    const text = stripHtml(raw);
    return text.slice(0, SNAPSHOT_CHARS);
  }

  throw new Error("Too many redirects");
}

async function notifyWebhook(
  url: string,
  api: { display_name: string },
  change: { severity: string; ai_summary: string; suggested_patch: string },
) {
  const emoji =
    change.severity === "breaking"
      ? "\u{1F6A8}"
      : change.severity === "deprecation"
        ? "\u26A0\uFE0F"
        : "\u2139\uFE0F";
  const content =
    `${emoji} **${api.display_name} API change detected** (${change.severity})\n` +
    `${change.ai_summary}\n` +
    (change.suggested_patch
      ? "```\n" + change.suggested_patch.slice(0, 1200) + "\n```"
      : "");
  try {
    // Works for both Discord and Slack incoming webhooks - both accept
    // a JSON body with a top-level "content" field for Discord, and
    // Slack accepts "text". We send both keys; each platform ignores
    // the field it doesn't understand.
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, text: content }),
    });
  } catch (err) {
    console.error("Webhook notification failed:", err);
  }
}

async function classifyChange(
  base44: ReturnType<typeof createClientFromRequest>,
  apiName: string,
  sdkLanguage: string,
  previousSnapshot: string,
  newSnapshot: string,
) {
  const prompt = `You are monitoring the public changelog for the "${apiName}" API.

Below is the PREVIOUS snapshot of the top of the changelog page, and the NEW snapshot
taken just now. Identify what is NEW in the changelog since the previous snapshot
(new entries that appear in NEW but not in PREVIOUS), then assess it for a developer
who has integrated with this API.

PREVIOUS SNAPSHOT:
"""
${previousSnapshot || "(none yet - this is the first check)"}
"""

NEW SNAPSHOT:
"""
${newSnapshot}
"""

Respond with your assessment of the newest, most significant change only.`;

  const result = await base44.integrations.Core.InvokeLLM({
    prompt,
    response_json_schema: {
      type: "object",
      properties: {
        has_meaningful_change: {
          type: "boolean",
          description:
            "False if NEW is effectively identical to PREVIOUS (no real new entry)",
        },
        severity: {
          type: "string",
          enum: ["breaking", "deprecation", "minor", "unknown"],
        },
        summary: {
          type: "string",
          description: "2-3 plain-English sentences a developer can scan quickly",
        },
        suggested_patch: {
          type: "string",
          description: `A short, realistic example code snippet in ${sdkLanguage === "any" ? "JavaScript" : sdkLanguage} showing how to adapt to this change. Empty string if not applicable.`,
        },
      },
      required: ["has_meaningful_change", "severity", "summary"],
    },
  });

  return result as {
    has_meaningful_change: boolean;
    severity: "breaking" | "deprecation" | "minor" | "unknown";
    summary: string;
    suggested_patch?: string;
  };
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  const webhookUrl = Deno.env.get("NOTIFY_WEBHOOK_URL");

  let body: { trackedApiId?: string } = {};
  try {
    body = await req.json();
  } catch {
    // no body is fine - means "check everything"
  }

  const apis = body.trackedApiId
    ? [await base44.asServiceRole.entities.TrackedApi.get(body.trackedApiId)]
    : await base44.asServiceRole.entities.TrackedApi.filter({ active: true });

  const results = [];

  for (const api of apis) {
    if (!api) continue;
    try {
      const snapshot = await fetchChangelogSnapshot(api.changelog_url);
      const newHash = hashText(snapshot);
      const previousHash = api.last_hash || "";
      const previousSnapshot = api.last_snapshot || "";

      let changeCreated = false;

      if (newHash !== previousHash) {
        const classification = await classifyChange(
          base44,
          api.display_name,
          api.sdk_language || "any",
          previousSnapshot,
          snapshot,
        );

        if (classification.has_meaningful_change) {
          const changeEvent = await base44.asServiceRole.entities.ChangeEvent.create({
            tracked_api_id: api.id,
            tracked_api_name: api.display_name,
            detected_at: new Date().toISOString(),
            severity: classification.severity,
            ai_summary: classification.summary,
            suggested_patch: classification.suggested_patch || "",
            raw_excerpt: snapshot.slice(0, 1500),
            status: "new",
          });
          changeCreated = true;

          if (webhookUrl) {
            await notifyWebhook(webhookUrl, api, {
              severity: classification.severity,
              ai_summary: classification.summary,
              suggested_patch: classification.suggested_patch || "",
            });
          }

          results.push({ api: api.display_name, change: changeEvent.id });
        }
      }

      await base44.asServiceRole.entities.TrackedApi.update(api.id, {
        last_checked_at: new Date().toISOString(),
        last_hash: newHash,
        last_snapshot: snapshot,
        last_check_error: "",
      });

      if (!changeCreated) {
        results.push({ api: api.display_name, change: null });
      }
    } catch (err) {
      console.error(`Check failed for ${api.display_name}:`, err);
      await base44.asServiceRole.entities.TrackedApi.update(api.id, {
        last_checked_at: new Date().toISOString(),
        last_check_error: String(err instanceof Error ? err.message : err),
      });
      results.push({ api: api.display_name, error: String(err) });
    }
  }

  return Response.json({ checked: results.length, results });
});
