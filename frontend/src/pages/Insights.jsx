import { useEffect, useState } from "react";
import { Brain, Sparkles, ThumbsUp, AlertTriangle, Lightbulb, RefreshCcw } from "lucide-react";
import { api, formatApiErrorDetail } from "../api/client";
import AppShell from "../components/AppShell";

export default function Insights() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/moodle/insights");
      setData(data);
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <AppShell>
      <div className="mb-6 flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-heading text-3xl sm:text-4xl font-extrabold tracking-tight flex items-center gap-2">
            <Brain className="w-8 h-8" strokeWidth={2.5} />
            Strengths &amp; Weaknesses
          </h1>
          <p className="text-[#52525B] mt-2">AI-generated analysis from your Moodle grades.</p>
        </div>
        <button onClick={load} className="nb-btn bg-white" data-testid="refresh-insights">
          <RefreshCcw className="w-4 h-4" strokeWidth={2.5} /> Refresh
        </button>
      </div>

      {loading && (
        <div className="nb-card p-6 flex items-center gap-2" data-testid="insights-loading">
          <Sparkles className="w-5 h-5 animate-pulse" strokeWidth={2.5}/> Analyzing your performance…
        </div>
      )}

      {error && !loading && (
        <div className="nb-card p-5 bg-[#FEE2E2]" data-testid="insights-error">
          <div className="font-heading font-extrabold mb-1">Error</div>
          <div className="text-sm text-[#991B1B]">{error}</div>
        </div>
      )}

      {!loading && !error && data && (
        <>
          {data.summary && (
            <div className="nb-card p-5 bg-[#F0FDF4] mb-5" data-testid="insights-summary">
              <div className="text-xs font-bold uppercase tracking-widest mb-2">Summary</div>
              <p className="text-sm leading-relaxed">{data.summary}</p>
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-5">
            <section className="nb-card p-5 bg-[#F0FDF4]" data-testid="strengths-card">
              <div className="flex items-center gap-2 mb-4">
                <ThumbsUp className="w-5 h-5" strokeWidth={2.5}/>
                <h2 className="font-heading text-xl font-extrabold">Strengths</h2>
              </div>
              {(data.strengths || []).length === 0 ? (
                <div className="text-sm text-[#52525B]">No clear strengths yet. Keep going!</div>
              ) : (
                <ul className="space-y-3">
                  {data.strengths.map((s, i) => (
                    <li key={i} className="p-3 bg-white nb-border rounded-lg">
                      <div className="font-semibold">{s.area}</div>
                      {s.evidence && <div className="text-sm text-[#52525B] mt-1">{s.evidence}</div>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="nb-card p-5 bg-[#FEE2E2]" data-testid="weaknesses-card">
              <div className="flex items-center gap-2 mb-4">
                <AlertTriangle className="w-5 h-5" strokeWidth={2.5}/>
                <h2 className="font-heading text-xl font-extrabold">Weaknesses</h2>
              </div>
              {(data.weaknesses || []).length === 0 ? (
                <div className="text-sm text-[#52525B]">No critical weaknesses detected.</div>
              ) : (
                <ul className="space-y-3">
                  {data.weaknesses.map((w, i) => (
                    <li key={i} className="p-3 bg-white nb-border rounded-lg">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold flex-1">{w.area}</span>
                        {w.priority && (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full nb-border bg-[#FEF9C3]">
                            {w.priority}
                          </span>
                        )}
                      </div>
                      {w.evidence && <div className="text-sm text-[#52525B] mt-1">{w.evidence}</div>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="nb-card p-5 mt-5 bg-[#FEF9C3]" data-testid="recommendations-card">
            <div className="flex items-center gap-2 mb-4">
              <Lightbulb className="w-5 h-5" strokeWidth={2.5}/>
              <h2 className="font-heading text-xl font-extrabold">Recommendations</h2>
            </div>
            {(data.recommendations || []).length === 0 ? (
              <div className="text-sm text-[#52525B]">No specific recommendations yet.</div>
            ) : (
              <ul className="space-y-3">
                {data.recommendations.map((r, i) => (
                  <li key={i} className="p-3 bg-white nb-border rounded-lg">
                    <div className="font-semibold">{r.action}</div>
                    {r.why && <div className="text-sm text-[#52525B] mt-1">{r.why}</div>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </AppShell>
  );
}
