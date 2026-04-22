import { useEffect, useState } from "react";
import { Clock, Sparkles, RefreshCcw, CheckCircle2, Lightbulb } from "lucide-react";
import { api, formatApiErrorDetail } from "../api/client";
import AppShell from "../components/AppShell";

export default function StudyPlan() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/moodle/study-plan");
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
            <Clock className="w-8 h-8" strokeWidth={2.5} />
            Your 7-Day Study Plan
          </h1>
          <p className="text-[#52525B] mt-2">Generated from your Moodle deadlines and enrolled courses.</p>
        </div>
        <button onClick={load} className="nb-btn bg-white" data-testid="refresh-plan">
          <RefreshCcw className="w-4 h-4" strokeWidth={2.5}/> Regenerate
        </button>
      </div>

      {loading && (
        <div className="nb-card p-6 flex items-center gap-2" data-testid="plan-loading">
          <Sparkles className="w-5 h-5 animate-pulse" strokeWidth={2.5}/> Building your plan…
        </div>
      )}
      {error && !loading && (
        <div className="nb-card p-5 bg-[#FEE2E2]" data-testid="plan-error">
          <div className="font-heading font-extrabold mb-1">Error</div>
          <div className="text-sm text-[#991B1B]">{error}</div>
        </div>
      )}

      {!loading && !error && data && (
        <>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="plan-days">
            {(data.plan || []).map((day, i) => (
              <div key={i} className="nb-card p-5 bg-white" data-testid={`plan-day-${i}`}>
                <div className="text-xs font-bold uppercase tracking-widest text-[#09090B]">{day.day}</div>
                <div className="font-heading text-xl font-extrabold mt-1 mb-3">{day.focus}</div>
                <ul className="space-y-2">
                  {(day.tasks || []).map((t, j) => (
                    <li key={j} className="flex gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" strokeWidth={2.5}/>
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
                {day.estimated_minutes && (
                  <div className="mt-3 inline-block px-2 py-1 bg-[#FDE68A] nb-border rounded-md text-xs font-bold">
                    ~{day.estimated_minutes} min
                  </div>
                )}
              </div>
            ))}
            {(data.plan || []).length === 0 && (
              <div className="text-sm text-[#52525B]">No plan generated yet.</div>
            )}
          </div>

          {(data.tips || []).length > 0 && (
            <section className="nb-card p-5 mt-6 bg-[#FEF9C3]" data-testid="plan-tips">
              <div className="flex items-center gap-2 mb-3">
                <Lightbulb className="w-5 h-5" strokeWidth={2.5}/>
                <h2 className="font-heading text-xl font-extrabold">Tips</h2>
              </div>
              <ul className="space-y-2">
                {data.tips.map((t, i) => (
                  <li key={i} className="flex gap-2 text-sm"><CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" strokeWidth={2.5}/><span>{t}</span></li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </AppShell>
  );
}
