import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Send, Plus, Trash2, Bot, User, Sparkles, Link2 } from "lucide-react";
import { api, formatApiErrorDetail } from "../api/client";
import AppShell from "../components/AppShell";
import { LevelSelect, SubjectSelect, LEVELS } from "../components/Selectors";

const MODELS = [
  { value: "claude", label: "Claude 4.5", dot: "#DB2777" },
  { value: "gpt", label: "GPT-5.2", dot: "#CA8A04" },
];

export default function Chat() {
  const [searchParams] = useSearchParams();
  const initialCourse = searchParams.get("course");

  const [conversations, setConversations] = useState([]);
  const [currentId, setCurrentId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [level, setLevel] = useState("all");
  const [subject, setSubject] = useState("General");
  const [model, setModel] = useState("claude");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState(initialCourse || "");
  const [useContext, setUseContext] = useState(!!initialCourse);

  const scrollRef = useRef(null);

  useEffect(() => {
    loadConversations();
    loadCourses();
  }, []);

  useEffect(() => {
    if (currentId) loadMessages(currentId);
    else setMessages([]);
  }, [currentId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  const loadCourses = async () => {
    try {
      const { data } = await api.get("/moodle/courses");
      setCourses(data.courses || []);
    } catch (e) {
      // not connected to moodle -> silent fallback
    }
  };

  const loadConversations = async () => {
    try {
      const { data } = await api.get("/conversations");
      setConversations(data);
      if (data.length && !currentId) setCurrentId(data[0].id);
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    }
  };

  const loadMessages = async (id) => {
    try {
      const { data } = await api.get(`/conversations/${id}`);
      setMessages(data.messages);
      if (data.conversation.level) setLevel(data.conversation.level);
      if (data.conversation.subject) setSubject(data.conversation.subject);
      if (data.conversation.moodle_course_id) {
        setCourseId(String(data.conversation.moodle_course_id));
        setUseContext(true);
      }
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    }
  };

  const newChat = async () => {
    try {
      const { data } = await api.post("/conversations", {
        title: "New Conversation",
        level,
        subject,
        moodle_course_id: courseId ? Number(courseId) : null,
      });
      setConversations((prev) => [data, ...prev]);
      setCurrentId(data.id);
      setMessages([]);
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    }
  };

  const deleteChat = async (id) => {
    if (!window.confirm("Delete this conversation?")) return;
    try {
      await api.delete(`/conversations/${id}`);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (currentId === id) {
        setCurrentId(null);
        setMessages([]);
      }
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    }
  };

  const send = async () => {
    const content = input.trim();
    if (!content || sending) return;
    setError("");

    let convId = currentId;
    if (!convId) {
      try {
        const { data } = await api.post("/conversations", {
          title: content.slice(0, 60),
          level,
          subject,
          moodle_course_id: courseId ? Number(courseId) : null,
        });
        setConversations((prev) => [data, ...prev]);
        setCurrentId(data.id);
        convId = data.id;
      } catch (e) {
        setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
        return;
      }
    }

    const optimisticUser = {
      id: `tmp-${Date.now()}`,
      conversation_id: convId,
      role: "user",
      content,
      created_at: new Date().toISOString(),
    };
    setMessages((m) => [...m, optimisticUser]);
    setInput("");
    setSending(true);

    try {
      const { data } = await api.post("/chat/send", {
        conversation_id: convId,
        content,
        model,
        level,
        subject,
        moodle_course_id: courseId ? Number(courseId) : null,
        use_moodle_context: useContext,
      });
      setMessages((m) => {
        const without = m.filter((x) => x.id !== optimisticUser.id);
        return [...without, data.user_message, data.ai_message];
      });
      loadConversations();
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== optimisticUser.id));
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    } finally {
      setSending(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const currentCourse = useMemo(
    () => courses.find((c) => String(c.id) === String(courseId)),
    [courses, courseId]
  );

  return (
    <AppShell>
      <div className="grid lg:grid-cols-[280px_1fr] gap-5">
        <aside className="nb-card p-4 h-[calc(100vh-160px)] flex flex-col" data-testid="chat-sidebar">
          <button onClick={newChat} data-testid="new-chat-btn" className="nb-btn bg-[#3B82F6] text-white w-full justify-center">
            <Plus className="w-4 h-4" strokeWidth={2.5} /> New chat
          </button>
          <div className="text-xs font-bold uppercase tracking-widest mt-5 mb-2">History</div>
          <div className="flex-1 overflow-y-auto pr-1 space-y-2">
            {conversations.length === 0 && (
              <div className="text-sm text-[#52525B] p-3 bg-[#F4F4F5] nb-border rounded-lg">
                No conversations yet. Start one!
              </div>
            )}
            {conversations.map((c) => (
              <div
                key={c.id}
                data-testid={`conv-item-${c.id}`}
                className={`group flex items-center gap-2 p-3 rounded-lg border-2 cursor-pointer transition-all ${
                  currentId === c.id
                    ? "bg-[#DBEAFE] border-[#09090B] nb-shadow"
                    : "border-[#E4E4E7] hover:border-[#09090B] hover:bg-white"
                }`}
                onClick={() => setCurrentId(c.id)}
              >
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">{c.title || "Untitled"}</div>
                  <div className="text-xs text-[#71717A] truncate">
                    {(LEVELS.find((l) => l.value === c.level)?.label) || "All"} · {c.subject}
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteChat(c.id);
                  }}
                  aria-label="Delete"
                  className="opacity-60 hover:opacity-100 p-1"
                  data-testid={`delete-conv-${c.id}`}
                >
                  <Trash2 className="w-4 h-4" strokeWidth={2.5} />
                </button>
              </div>
            ))}
          </div>
        </aside>

        <section className="nb-card flex flex-col h-[calc(100vh-160px)]" data-testid="chat-main">
          <div className="p-4 border-b-2 border-[#09090B] flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1 min-w-[200px] flex-1">
              <label className="text-xs font-bold uppercase tracking-widest">Moodle Course</label>
              <select
                data-testid="course-select"
                className="nb-input font-semibold cursor-pointer"
                value={courseId}
                onChange={(e) => { setCourseId(e.target.value); if (e.target.value) setUseContext(true); }}
              >
                <option value="">— None (generic tutor) —</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{c.fullname}</option>
                ))}
              </select>
            </div>
            <LevelSelect value={level} onChange={setLevel} />
            <SubjectSelect value={subject} onChange={setSubject} />
            <div className="flex flex-col gap-1">
              <label className="text-xs font-bold uppercase tracking-widest">Model</label>
              <div className="flex gap-2" data-testid="model-toggle">
                {MODELS.map((m) => (
                  <button
                    key={m.value}
                    onClick={() => setModel(m.value)}
                    data-testid={`model-${m.value}`}
                    className={`nb-btn text-sm ${
                      model === m.value ? "bg-[#09090B] text-white" : "bg-white text-[#09090B]"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.dot }} />
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="px-4 py-2 border-b-2 border-[#09090B] bg-[#FAFAFA] flex items-center gap-3 flex-wrap text-xs">
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={useContext}
                onChange={(e) => setUseContext(e.target.checked)}
                data-testid="use-moodle-context"
              />
              <span className="flex items-center gap-1">
                <Link2 className="w-3.5 h-3.5" strokeWidth={2.5}/>
                Ground in Moodle
              </span>
            </label>
            {currentCourse && useContext && (
              <span className="px-2 py-1 bg-[#FCE7F3] nb-border rounded-md font-bold" data-testid="active-course-chip">
                {currentCourse.fullname}
              </span>
            )}
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4" data-testid="chat-messages">
            {messages.length === 0 && <EmptyState subject={subject} course={currentCourse} />}
            {messages.map((m) => (
              <MessageBubble key={m.id} msg={m} />
            ))}
            {sending && (
              <div className="flex items-center gap-2 text-sm text-[#52525B] bubble-in">
                <Sparkles className="w-4 h-4 animate-pulse" strokeWidth={2.5} />
                Thinking…
              </div>
            )}
          </div>

          {error && (
            <div className="mx-4 mb-2 p-3 bg-[#FEE2E2] nb-border rounded-lg text-sm font-semibold text-[#991B1B]" data-testid="chat-error">
              {error}
            </div>
          )}

          <div className="p-4 border-t-2 border-[#09090B] bg-[#FAFAFA]">
            <div className="flex gap-2">
              <textarea
                data-testid="chat-input"
                className="nb-input flex-1 resize-none"
                rows={2}
                placeholder="Ask your tutor anything… (Enter to send, Shift+Enter for new line)"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
              />
              <button
                onClick={send}
                disabled={sending || !input.trim()}
                data-testid="chat-send-btn"
                className="nb-btn bg-[#3B82F6] text-white self-stretch"
              >
                <Send className="w-4 h-4" strokeWidth={2.5} />
                Send
              </button>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

function EmptyState({ subject, course }) {
  const ideas = course
    ? [
        `Summarize the key topics of ${course.fullname}`,
        "What am I struggling with based on my grades?",
        "Give me a 5-question warm-up quiz",
        "Explain the next upcoming topic simply",
      ]
    : [
        "Explain photosynthesis like I'm 10",
        "Walk me through solving quadratic equations",
        "Summarize the causes of WWI",
        "What is Big-O notation?",
      ];
  return (
    <div className="h-full flex flex-col items-center justify-center text-center gap-4 py-10">
      <div className="w-16 h-16 bg-[#FDE68A] nb-border rounded-xl flex items-center justify-center">
        <Bot strokeWidth={2.5} className="w-8 h-8" />
      </div>
      <h2 className="font-heading text-2xl font-extrabold">
        {course ? `Ready to study ${course.shortname || course.fullname}?` : `Ready to study ${subject}?`}
      </h2>
      <p className="text-[#52525B] max-w-md">Type a question below or try one of these prompts:</p>
      <div className="flex flex-wrap gap-2 justify-center max-w-xl">
        {ideas.map((i) => (
          <div key={i} className="px-3 py-2 bg-white nb-border rounded-lg text-sm font-semibold">
            {i}
          </div>
        ))}
      </div>
    </div>
  );
}

function MessageBubble({ msg }) {
  const isUser = msg.role === "user";
  const modelTheme = msg.model === "claude" ? "#FCE7F3" : msg.model === "gpt" ? "#FEF9C3" : "#F4F4F5";
  return (
    <div className={`flex gap-3 bubble-in ${isUser ? "flex-row-reverse" : ""}`} data-testid={`message-${msg.role}`}>
      <div
        className="w-9 h-9 flex-shrink-0 nb-border rounded-lg flex items-center justify-center"
        style={{ backgroundColor: isUser ? "#DBEAFE" : modelTheme }}
      >
        {isUser ? <User className="w-4 h-4" strokeWidth={2.5} /> : <Bot className="w-4 h-4" strokeWidth={2.5} />}
      </div>
      <div
        className={`max-w-[80%] nb-border rounded-xl px-4 py-3 nb-shadow ${isUser ? "bg-[#DBEAFE]" : ""}`}
        style={!isUser ? { backgroundColor: modelTheme } : {}}
      >
        {!isUser && msg.model && (
          <div className="text-[10px] font-bold uppercase tracking-widest mb-1 opacity-70">
            {msg.model === "claude" ? "Claude Sonnet 4.5" : "GPT-5.2"}
          </div>
        )}
        <div className="whitespace-pre-wrap text-sm leading-relaxed">{msg.content}</div>
      </div>
    </div>
  );
}
