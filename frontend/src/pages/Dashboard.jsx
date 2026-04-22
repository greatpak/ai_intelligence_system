import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, CalendarDays, Trophy, Target, ArrowRight, MessageSquare, Clock, Brain } from "lucide-react";
import { api, formatApiErrorDetail } from "../api/client";
import AppShell from "../components/AppShell";

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/moodle/dashboard");
        setData(data);
      } catch (e) {
        setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <AppShell>
        <div className="nb-card p-6 font-heading text-lg" data-testid="dashboard-loading">
          Loading your Moodle data…
        </div>
      </AppShell>
    );
  }

  if (error) {
    return (
      <AppShell>
        <div className="nb-card p-6 bg-[#FEE2E2]" data-testid="dashboard-error">
          <div className="font-heading text-xl font-extrabold mb-2">Couldn't load Moodle data</div>
          <div className="text-sm text-[#991B1B]">{error}</div>
          <Link to="/login" className="nb-btn bg-white mt-4 inline-flex">Back to login</Link>
        </div>
      </AppShell>
    );
  }

  const courses = data?.courses || [];
  const upcoming = data?.upcoming || [];
  const grades = data?.course_grades || [];

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="font-heading text-3xl sm:text-4xl font-extrabold tracking-tight">
          Hi, {data?.user?.fullname?.split(" ")[0] || "there"} 👋
        </h1>
        <p className="text-[#52525B] mt-2">
          Your Moodle-connected study hub. Everything below comes straight from your courses.
        </p>
      </div>

      <div className="grid md:grid-cols-4 gap-4 mb-6">
        <StatCard icon={BookOpen} color="#DBEAFE" label="Courses" value={data?.courses_count ?? 0} testid="stat-courses" />
        <StatCard icon={CalendarDays} color="#FCE7F3" label="Upcoming" value={upcoming.length} testid="stat-upcoming" />
        <StatCard icon={Trophy} color="#FEF9C3" label="Tracked" value={grades.length} testid="stat-grades" />
        <StatCard icon={Target} color="#F0FDF4" label="Ready" value="AI" testid="stat-ai" />
      </div>

      <div className="grid lg:grid-cols-3 gap-5 mb-6">
        <Link to="/chat" className="nb-card p-5 bg-[#DBEAFE] hover:-translate-y-1 transition-transform" data-testid="cta-chat">
          <MessageSquare className="w-6 h-6 mb-3" strokeWidth={2.5} />
          <div className="font-heading font-extrabold text-lg">Ask your tutor</div>
          <div className="text-sm mt-1">Grounded in your course context.</div>
          <div className="mt-3 text-sm font-bold inline-flex items-center gap-1">Open <ArrowRight className="w-4 h-4" strokeWidth={2.5}/></div>
        </Link>
        <Link to="/insights" className="nb-card p-5 bg-[#FCE7F3] hover:-translate-y-1 transition-transform" data-testid="cta-insights">
          <Brain className="w-6 h-6 mb-3" strokeWidth={2.5} />
          <div className="font-heading font-extrabold text-lg">Strengths &amp; weaknesses</div>
          <div className="text-sm mt-1">AI analysis of your grades.</div>
          <div className="mt-3 text-sm font-bold inline-flex items-center gap-1">See insights <ArrowRight className="w-4 h-4" strokeWidth={2.5}/></div>
        </Link>
        <Link to="/study-plan" className="nb-card p-5 bg-[#FEF9C3] hover:-translate-y-1 transition-transform" data-testid="cta-plan">
          <Clock className="w-6 h-6 mb-3" strokeWidth={2.5} />
          <div className="font-heading font-extrabold text-lg">Weekly study plan</div>
          <div className="text-sm mt-1">Built from your deadlines.</div>
          <div className="mt-3 text-sm font-bold inline-flex items-center gap-1">Generate <ArrowRight className="w-4 h-4" strokeWidth={2.5}/></div>
        </Link>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <section className="nb-card p-5" data-testid="courses-section">
          <div className="flex items-center gap-2 mb-4">
            <BookOpen className="w-5 h-5" strokeWidth={2.5}/>
            <h2 className="font-heading text-xl font-extrabold">Your courses</h2>
          </div>
          {courses.length === 0 ? (
            <div className="text-sm text-[#52525B]">No enrolled courses yet.</div>
          ) : (
            <div className="space-y-3">
              {courses.map((c) => {
                const grade = grades.find((g) => g.course_id === c.id);
                return (
                  <div key={c.id} className="p-3 bg-[#FAFAFA] nb-border rounded-lg flex items-center gap-3" data-testid={`course-row-${c.id}`}>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate">{c.fullname}</div>
                      <div className="text-xs text-[#71717A]">{c.shortname}</div>
                    </div>
                    {grade?.overall != null && (
                      <div className="px-2 py-1 bg-[#FDE68A] nb-border rounded-md text-xs font-bold">{grade.overall}</div>
                    )}
                    <Link to={`/chat?course=${c.id}`} className="nb-btn bg-[#3B82F6] text-white text-xs" data-testid={`course-chat-${c.id}`}>
                      Chat
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="nb-card p-5" data-testid="upcoming-section">
          <div className="flex items-center gap-2 mb-4">
            <CalendarDays className="w-5 h-5" strokeWidth={2.5}/>
            <h2 className="font-heading text-xl font-extrabold">Upcoming deadlines</h2>
          </div>
          {upcoming.length === 0 ? (
            <div className="text-sm text-[#52525B]">Nothing on the horizon. Nice!</div>
          ) : (
            <div className="space-y-3">
              {upcoming.map((e) => (
                <div key={e.id} className="p-3 bg-[#FAFAFA] nb-border rounded-lg" data-testid={`event-${e.id}`}>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-[#FCE7F3] nb-border rounded-md text-[10px] font-bold uppercase">{e.modulename || "event"}</span>
                    <div className="font-semibold truncate">{e.name}</div>
                  </div>
                  <div className="text-xs text-[#71717A] mt-1">
                    {e.course} · {e.timestart ? new Date(e.timestart * 1000).toLocaleString() : "no date"}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

function StatCard({ icon: Icon, color, label, value, testid }) {
  return (
    <div className="nb-card p-4 flex items-center gap-3" style={{ backgroundColor: color }} data-testid={testid}>
      <div className="w-10 h-10 bg-white nb-border rounded-lg flex items-center justify-center">
        <Icon className="w-5 h-5" strokeWidth={2.5} />
      </div>
      <div>
        <div className="font-heading text-2xl font-extrabold">{value}</div>
        <div className="text-xs font-bold uppercase tracking-widest">{label}</div>
      </div>
    </div>
  );
}
