import { useState } from "react";
import { Sparkles, Bot } from "lucide-react";
import { api, formatApiErrorDetail } from "../api/client";
import AppShell from "../components/AppShell";
import { LevelSelect, SubjectSelect } from "../components/Selectors";

export default function Compare() {
  const [input, setInput] = useState("");
  const [level, setLevel] = useState("all");
  const [subject, setSubject] = useState("General");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const run = async () => {
    const content = input.trim();
    if (!content || loading) return;
    setError("");
    setLoading(true);
    setResult(null);
    try {
      const { data } = await api.post("/chat/compare", { content, level, subject });
      setResult(data);
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="font-heading text-3xl sm:text-4xl font-extrabold tracking-tight">
          Compare AI Tutors
        </h1>
        <p className="text-[#52525B] mt-2">
          Ask once — get independent answers from <strong>Claude Sonnet 4.5</strong> and{" "}
          <strong>GPT-5.2</strong> side by side.
        </p>
      </div>

      <div className="nb-card p-5 mb-6" data-testid="compare-form">
        <div className="flex flex-wrap gap-3 mb-4">
          <LevelSelect value={level} onChange={setLevel} testid="compare-level" />
          <SubjectSelect value={subject} onChange={setSubject} testid="compare-subject" />
        </div>
        <textarea
          data-testid="compare-input"
          rows={3}
          className="nb-input"
          placeholder="Type a question and hit Compare…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <div className="flex items-center justify-between mt-4 gap-3">
          <div className="text-xs text-[#71717A]">
            Both models will respond independently. This may take 10–30 seconds.
          </div>
          <button
            onClick={run}
            disabled={loading || !input.trim()}
            data-testid="compare-submit-btn"
            className="nb-btn bg-[#3B82F6] text-white"
          >
            <Sparkles className="w-4 h-4" strokeWidth={2.5} />
            {loading ? "Comparing…" : "Compare"}
          </button>
        </div>
        {error && (
          <div className="mt-4 p-3 bg-[#FEE2E2] nb-border rounded-lg text-sm font-semibold text-[#991B1B]" data-testid="compare-error">
            {error}
          </div>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <ResponseCard
          title="Claude Sonnet 4.5"
          color="#FCE7F3"
          content={result?.claude}
          loading={loading}
          testid="claude-response"
        />
        <ResponseCard
          title="GPT-5.2"
          color="#FEF9C3"
          content={result?.gpt}
          loading={loading}
          testid="gpt-response"
        />
      </div>
    </AppShell>
  );
}

function ResponseCard({ title, color, content, loading, testid }) {
  return (
    <div className="nb-card p-0 overflow-hidden" data-testid={testid}>
      <div className="p-4 border-b-2 border-[#09090B] flex items-center gap-2" style={{ backgroundColor: color }}>
        <div className="w-8 h-8 bg-white nb-border rounded-lg flex items-center justify-center">
          <Bot className="w-4 h-4" strokeWidth={2.5} />
        </div>
        <div className="font-heading font-extrabold">{title}</div>
      </div>
      <div className="p-4 min-h-[260px]" style={{ backgroundColor: color }}>
        {loading && <div className="text-sm text-[#52525B] flex items-center gap-2"><Sparkles className="animate-pulse w-4 h-4" strokeWidth={2.5}/>Thinking…</div>}
        {!loading && !content && (
          <div className="text-sm text-[#71717A]">Response will appear here.</div>
        )}
        {!loading && content && (
          <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#09090B]">
            {content}
          </div>
        )}
      </div>
    </div>
  );
}
