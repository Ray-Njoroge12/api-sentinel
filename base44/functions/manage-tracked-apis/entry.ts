import { createClientFromRequest } from "npm:@base44/sdk";
import { assertSafeUrl } from "../../shared/url-safety.ts";

const DEFAULT_APIS = [
  {
    name: "stripe",
    display_name: "Stripe",
    changelog_url: "https://docs.stripe.com/changelog",
    sdk_language: "javascript",
  },
  {
    name: "github",
    display_name: "GitHub",
    changelog_url: "https://github.blog/changelog/",
    sdk_language: "javascript",
  },
  {
    name: "openai",
    display_name: "OpenAI",
    changelog_url: "https://developers.openai.com/api/docs/changelog",
    sdk_language: "python",
  },
  {
    name: "slack",
    display_name: "Slack",
    changelog_url: "https://docs.slack.dev/changelog",
    sdk_language: "javascript",
  },
];

const MAX_TRACKED_APIS = 25; // basic abuse/cost guard - stops runaway lists

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  let body: {
    action?: "add" | "remove" | "seed";
    name?: string;
    display_name?: string;
    changelog_url?: string;
    sdk_language?: string;
    id?: string;
  } = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (body.action === "seed") {
    const existing = await base44.asServiceRole.entities.TrackedApi.list();
    if (existing.length > 0) {
      return Response.json({ seeded: false, count: existing.length });
    }
    const created = await base44.asServiceRole.entities.TrackedApi.bulkCreate(
      DEFAULT_APIS,
    );
    return Response.json({ seeded: true, count: created.length });
  }

  if (body.action === "add") {
    const { name, display_name, changelog_url, sdk_language } = body;
    if (!name || !display_name || !changelog_url) {
      return Response.json(
        { error: "name, display_name, and changelog_url are required" },
        { status: 400 },
      );
    }

    try {
      await assertSafeUrl(changelog_url);
    } catch (err) {
      return Response.json(
        { error: err instanceof Error ? err.message : "Unsafe URL" },
        { status: 400 },
      );
    }

    const existing = await base44.asServiceRole.entities.TrackedApi.list();
    if (existing.length >= MAX_TRACKED_APIS) {
      return Response.json(
        { error: `Limit of ${MAX_TRACKED_APIS} tracked APIs reached` },
        { status: 400 },
      );
    }

    const created = await base44.asServiceRole.entities.TrackedApi.create({
      name,
      display_name,
      changelog_url,
      sdk_language: sdk_language || "javascript",
      active: true,
    });
    return Response.json({ created });
  }

  if (body.action === "remove") {
    if (!body.id) {
      return Response.json({ error: "id is required" }, { status: 400 });
    }
    const result = await base44.asServiceRole.entities.TrackedApi.delete(
      body.id,
    );
    return Response.json({ deleted: result.success });
  }

  return Response.json(
    { error: "action must be one of: add, remove, seed" },
    { status: 400 },
  );
});
