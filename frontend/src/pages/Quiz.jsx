import { useState } from "react";
import { ClipboardList, Check, X, RotateCcw, Sparkles } from "lucide-react";
import { api, formatApiErrorDetail } from "../api/client";
import AppShell from "../components/AppShell";
import { LevelSelect, SubjectSelect } from "../components/Selectors";

const DIFFICULTIES = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

const MODELS = [
  { value: "gpt", label: "GPT-5.2" },
  { value: "claude", label: "Claude 4.5" },
];

export default function Quiz() {
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("all");
  const [subject, setSubject] = useState("General");
  const [difficulty, setDifficulty] = useState("medium");
  const [numQuestions, setNumQuestions] = useState(5);
  const [model, setModel] = useState("gpt");

  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const generate = async () => {
    if (!topic.trim() || loading) return;
    setError("");
    setLoading(true);
    setQuiz(null);
    setAnswers({});
    setSubmitted(false);
    try {
      const { data } = await api.post("/quiz/generate", {
        topic: topic.trim(),
        level,
        subject,
        difficulty,
        num_questions: Number(numQuestions),
        model,
      });
      setQuiz(data);
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    } finally {
      setLoading(false);
    }
  };

  const selectAnswer = (qi, oi) => {
    if (submitted) return;
    setAnswers((a) => ({ ...a, [qi]: oi }));
  };

  const submit = () => setSubmitted(true);

  const reset = () => {
    setAnswers({});
    setSubmitted(false);
  };

  const score = quiz
    ? quiz.questions.reduce((acc, q, i) => (answers[i] === q.correct_index ? acc + 1 : acc), 0)
    : 0;

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="font-heading text-3xl sm:text-4xl font-extrabold tracking-tight">
          Quiz Generator
        </h1>
        <p className="text-[#52525B] mt-2">
          Turn any topic into an instant multiple-choice quiz.
        </p>
      </div>

      <div className="nb-card p-5 mb-6" data-testid="quiz-form">
        <label className="text-xs font-bold uppercase tracking-widest">Topic</label>
        <input
          data-testid="quiz-topic-input"
          className="nb-input mt-1"
          placeholder="e.g. Photosynthesis, Linear Algebra basics, WWII timeline"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />
        <div className="grid sm:grid-cols-2 md:grid-cols-5 gap-3 mt-4">
          <LevelSelect value={level} onChange={setLevel} testid="quiz-level" />
          <SubjectSelect value={subject} onChange={setSubject} testid="quiz-subject" />
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold uppercase tracking-widest">Difficulty</label>
            <select
              data-testid="quiz-difficulty"
              className="nb-input font-semibold cursor-pointer"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
            >
              {DIFFICULTIES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold uppercase tracking-widest">Questions</label>
            <select
              data-testid="quiz-num"
              className="nb-input font-semibold cursor-pointer"
              value={numQuestions}
              onChange={(e) => setNumQuestions(e.target.value)}
            >
              {[3, 5, 7, 10].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold uppercase tracking-widest">Model</label>
            <select
              data-testid="quiz-model"
              className="nb-input font-semibold cursor-pointer"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            >
              {MODELS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button
            onClick={generate}
            disabled={loading || !topic.trim()}
            data-testid="quiz-generate-btn"
            className="nb-btn bg-[#3B82F6] text-white"
          >
            <Sparkles className="w-4 h-4" strokeWidth={2.5} />
            {loading ? "Generating…" : "Generate Quiz"}
          </button>
        </div>
        {error && (
          <div className="mt-4 p-3 bg-[#FEE2E2] nb-border rounded-lg text-sm font-semibold text-[#991B1B]" data-testid="quiz-error">
            {error}
          </div>
        )}
      </div>

      {quiz && (
        <div className="nb-card p-5" data-testid="quiz-results">
          <div className="flex items-center gap-2 mb-5">
            <ClipboardList className="w-5 h-5" strokeWidth={2.5} />
            <h2 className="font-heading text-xl font-extrabold">{quiz.topic}</h2>
            <span className="ml-auto text-xs font-bold uppercase tracking-widest px-3 py-1 bg-[#FEF9C3] nb-border rounded-full">
              {quiz.difficulty} · {quiz.questions.length} Qs
            </span>
          </div>

          <div className="space-y-6">
            {quiz.questions.map((q, qi) => (
              <div key={qi} className="p-4 bg-[#FAFAFA] nb-border rounded-xl" data-testid={`quiz-q-${qi}`}>
                <div className="flex gap-2 mb-3">
                  <span className="font-heading font-extrabold">Q{qi + 1}.</span>
                  <span className="font-semibold">{q.question}</span>
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {q.options?.map((opt, oi) => {
                    const selected = answers[qi] === oi;
                    const correct = submitted && oi === q.correct_index;
                    const wrong = submitted && selected && oi !== q.correct_index;
                    return (
                      <button
                        key={oi}
                        onClick={() => selectAnswer(qi, oi)}
                        data-testid={`quiz-q-${qi}-opt-${oi}`}
                        disabled={submitted}
                        className={`text-left p-3 nb-border rounded-lg font-semibold text-sm transition-colors flex items-start gap-2 ${
                          correct
                            ? "bg-[#BBF7D0]"
                            : wrong
                            ? "bg-[#FECACA]"
                            : selected
                            ? "bg-[#DBEAFE]"
                            : "bg-white hover:bg-[#F4F4F5]"
                        }`}
                      >
                        <span className="font-heading font-extrabold">{String.fromCharCode(65 + oi)}.</span>
                        <span className="flex-1">{opt}</span>
                        {correct && <Check className="w-4 h-4" strokeWidth={2.5} />}
                        {wrong && <X className="w-4 h-4" strokeWidth={2.5} />}
                      </button>
                    );
                  })}
                </div>
                {submitted && q.explanation && (
                  <div className="mt-3 p-3 bg-white nb-border rounded-lg text-sm">
                    <span className="font-bold">Explanation: </span>{q.explanation}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="mt-6 flex items-center gap-3 flex-wrap">
            {!submitted ? (
              <button
                onClick={submit}
                disabled={Object.keys(answers).length !== quiz.questions.length}
                data-testid="quiz-submit-btn"
                className="nb-btn bg-[#22C55E] text-white"
              >
                <Check className="w-4 h-4" strokeWidth={2.5} />
                Submit Answers
              </button>
            ) : (
              <>
                <div
                  className="px-4 py-3 bg-[#FDE68A] nb-border rounded-lg font-heading font-extrabold"
                  data-testid="quiz-score"
                >
                  Score: {score} / {quiz.questions.length}
                </div>
                <button onClick={reset} className="nb-btn bg-white" data-testid="quiz-retry-btn">
                  <RotateCcw className="w-4 h-4" strokeWidth={2.5} /> Try again
                </button>
                <button onClick={generate} className="nb-btn bg-[#3B82F6] text-white" data-testid="quiz-new-btn">
                  <Sparkles className="w-4 h-4" strokeWidth={2.5} /> New quiz
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
