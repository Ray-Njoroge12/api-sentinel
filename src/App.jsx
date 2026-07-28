import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  RadioTower,
  Plus,
  RefreshCw,
  AlertTriangle,
  AlertOctagon,
  Info,
  ExternalLink,
} from "lucide-react";

const TrackedApi = base44.entities.TrackedApi;
const ChangeEvent = base44.entities.ChangeEvent;

const SEVERITY_STYLES = {
  breaking: {
    icon: AlertOctagon,
    badge: "bg-red-50 text-red-700 border-red-200",
  },
  deprecation: {
    icon: AlertTriangle,
    badge: "bg-amber-50 text-amber-700 border-amber-200",
  },
  minor: {
    icon: Info,
    badge: "bg-blue-50 text-blue-700 border-blue-200",
  },
  unknown: {
    icon: Info,
    badge: "bg-slate-50 text-slate-600 border-slate-200",
  },
};

function timeAgo(iso) {
  if (!iso) return "never";
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export default function App() {
  const [apis, setApis] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [newApi, setNewApi] = useState({
    name: "",
    display_name: "",
    changelog_url: "",
  });
  const [showAddForm, setShowAddForm] = useState(false);
  const [addError, setAddError] = useState("");

  const loadData = useCallback(async () => {
    const [apiList, eventList] = await Promise.all([
      TrackedApi.list("-created_date"),
      ChangeEvent.list("-detected_at", 50),
    ]);
    setApis(apiList);
    setEvents(eventList);
    setLoading(false);
  }, []);

  useEffect(() => {
    const seedAndLoad = async () => {
      try {
        await base44.functions.invoke("manage-tracked-apis", {
          action: "seed",
        });
      } catch (err) {
        console.error("Seed failed:", err);
      }
      await loadData();
    };
    seedAndLoad();
  }, [loadData]);

  useEffect(() => {
    const unsubApi = TrackedApi.subscribe(() => loadData());
    const unsubEvent = ChangeEvent.subscribe(() => loadData());
    return () => {
      unsubApi();
      unsubEvent();
    };
  }, [loadData]);

  const runCheck = async (trackedApiId) => {
    setChecking(true);
    try {
      await base44.functions.invoke(
        "check-apis",
        trackedApiId ? { trackedApiId } : {},
      );
      await loadData();
    } catch (err) {
      console.error("Check failed:", err);
    } finally {
      setChecking(false);
    }
  };

  const addApi = async (e) => {
    e.preventDefault();
    if (!newApi.name || !newApi.display_name || !newApi.changelog_url) return;
    setAddError("");
    try {
      const res = await base44.functions.invoke("manage-tracked-apis", {
        action: "add",
        ...newApi,
        sdk_language: "javascript",
      });
      if (res.data?.error) {
        setAddError(res.data.error);
        return;
      }
      setNewApi({ name: "", display_name: "", changelog_url: "" });
      setShowAddForm(false);
      await loadData();
    } catch (err) {
      setAddError(err.response?.data?.error || "Failed to add API");
    }
  };

  const removeApi = async (id) => {
    try {
      await base44.functions.invoke("manage-tracked-apis", {
        action: "remove",
        id,
      });
      await loadData();
    } catch (err) {
      console.error("Remove failed:", err);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-orange-50/30">
      <div className="max-w-3xl mx-auto px-6 py-16">
        {/* Header */}
        <div className="flex items-center justify-between mb-10">
          <div>
            <h1 className="text-3xl font-semibold text-slate-900 tracking-tight">
              <span className="inline-flex items-center gap-2 align-middle">
                <RadioTower className="w-7 h-7 text-orange-500" />
                <span className="font-bold">API Sentinel</span>
              </span>
            </h1>
            <p className="text-slate-500 mt-2 text-sm">
              Watches public API changelogs, classifies breaking changes with
              AI, and drafts migration snippets before they surprise you.
            </p>
          </div>
          <Button
            onClick={() => runCheck()}
            disabled={checking}
            className="h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 shadow-sm shrink-0"
          >
            <RefreshCw
              className={`w-4 h-4 mr-2 ${checking ? "animate-spin" : ""}`}
            />
            {checking ? "Checking..." : "Check now"}
          </Button>
        </div>

        {/* Tracked APIs */}
        <section className="mb-10">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide">
              Tracked APIs
            </h2>
            <button
              onClick={() => setShowAddForm((s) => !s)}
              className="text-sm text-slate-400 hover:text-slate-600 transition-colors flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> Add API
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={addApi}
              className="mb-4 p-4 bg-white rounded-xl border border-slate-100 shadow-sm space-y-2"
            >
              {addError && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {addError}
                </p>
              )}
              <Input
                placeholder="Key (e.g. twilio)"
                value={newApi.name}
                onChange={(e) =>
                  setNewApi({ ...newApi, name: e.target.value })
                }
              />
              <Input
                placeholder="Display name (e.g. Twilio)"
                value={newApi.display_name}
                onChange={(e) =>
                  setNewApi({ ...newApi, display_name: e.target.value })
                }
              />
              <Input
                placeholder="Changelog URL"
                value={newApi.changelog_url}
                onChange={(e) =>
                  setNewApi({ ...newApi, changelog_url: e.target.value })
                }
              />
              <Button type="submit" className="w-full rounded-lg">
                Add
              </Button>
            </form>
          )}

          <div className="space-y-2">
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <div className="w-6 h-6 border-2 border-slate-200 border-t-orange-500 rounded-full animate-spin" />
              </div>
            ) : (
              apis.map((api) => (
                <div
                  key={api.id}
                  className="group flex items-center gap-4 p-4 bg-white rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-all duration-200"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-800">
                        {api.display_name}
                      </span>
                      <a
                        href={api.changelog_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-slate-300 hover:text-slate-500"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      last checked {timeAgo(api.last_checked_at)}
                      {api.last_check_error ? (
                        <span className="text-red-500">
                          {" "}
                          &middot; error: {api.last_check_error.slice(0, 60)}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => runCheck(api.id)}
                    disabled={checking}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    Check
                  </Button>
                  <button
                    onClick={() => removeApi(api.id)}
                    className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-500 transition-all text-xs"
                  >
                    Remove
                  </button>
                </div>
              ))
            )}
            {!loading && apis.length === 0 && (
              <div className="text-center py-8 text-slate-400 text-sm">
                No APIs tracked yet. Add one above.
              </div>
            )}
          </div>
        </section>

        {/* Change feed */}
        <section>
          <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">
            Live change feed
          </h2>
          <div className="space-y-3">
            {events.length === 0 && !loading && (
              <div className="text-center py-12 text-slate-400 text-sm">
                No changes detected yet. Click "Check now" to run the first
                scan.
              </div>
            )}
            {events.map((ev) => {
              const style =
                SEVERITY_STYLES[ev.severity] || SEVERITY_STYLES.unknown;
              const Icon = style.icon;
              return (
                <div
                  key={ev.id}
                  className="p-5 bg-white rounded-xl border border-slate-100 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full border ${style.badge}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {ev.severity}
                      </span>
                      <span className="text-sm font-medium text-slate-700">
                        {ev.tracked_api_name}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400 shrink-0">
                      {timeAgo(ev.detected_at)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    {ev.ai_summary}
                  </p>
                  {ev.suggested_patch && (
                    <pre className="mt-3 p-3 bg-slate-900 text-slate-100 text-xs rounded-lg overflow-x-auto">
                      {ev.suggested_patch}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
