import { Link } from "react-router-dom";
import { GraduationCap, Sparkles, Scale, ClipboardList, ArrowRight, BookOpen } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Landing() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[#FAFAFA] grid-bg">
      <header className="bg-white border-b-2 border-[#09090B]">
        <div className="max-w-7xl mx-auto px-5 py-4 flex items-center gap-3">
          <div className="w-10 h-10 flex items-center justify-center bg-[#FDE68A] nb-border rounded-lg">
            <GraduationCap strokeWidth={2.5} className="w-5 h-5" />
          </div>
          <div className="font-heading text-xl font-extrabold">StuMan</div>
          <div className="ml-auto flex items-center gap-2">
            {user ? (
              <Link to="/dashboard" className="nb-btn bg-[#FDE68A]" data-testid="landing-dashboard-btn">Open Dashboard</Link>
            ) : (
              <Link to="/login" className="nb-btn bg-[#3B82F6] text-white" data-testid="landing-login-btn">
                Sign in with Moodle <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
              </Link>
            )}
          </div>
        </div>
      </header>

      <section className="max-w-7xl mx-auto px-5 py-16 sm:py-24">
        <div className="inline-flex items-center gap-2 bg-[#FCE7F3] nb-border rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest mb-8">
          <Sparkles className="w-4 h-4" strokeWidth={2.5} />
          Powered by Claude Sonnet 4.5 + GPT-5.2
        </div>
        <h1 className="font-heading text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#09090B] max-w-4xl leading-[1.05]">
          Your AI study partner for <span className="bg-[#FDE68A] nb-border rounded-xl px-3 py-1 inline-block rotate-[-1deg]">every subject</span>, every level.
        </h1>
        <p className="mt-6 text-lg text-[#52525B] max-w-2xl leading-relaxed">
          StuMan pairs you with two of the world's most capable AI tutors. Chat one-on-one,
          compare explanations side-by-side, and generate practice quizzes — from middle-school
          math to competitive exams.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link to="/login" className="nb-btn bg-[#3B82F6] text-white text-base" data-testid="hero-cta-primary">
            Sign in with Moodle <ArrowRight className="w-5 h-5" strokeWidth={2.5} />
          </Link>
          <a
            href="https://moodle-209278-0.cloudclusters.net/my/"
            target="_blank"
            rel="noreferrer"
            className="nb-btn bg-white text-base"
            data-testid="hero-cta-secondary"
          >
            Open Moodle
          </a>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-5 pb-24">
        <div className="grid md:grid-cols-3 gap-6">
          <FeatureCard
            color="#DBEAFE"
            icon={BookOpen}
            title="Subject Tutor"
            body="Personalized, step-by-step explanations tailored to K-12, college, or exam prep."
          />
          <FeatureCard
            color="#FCE7F3"
            icon={Scale}
            title="Compare Claude & GPT"
            body="Ask one question, get two independent answers side-by-side. See which explains better."
          />
          <FeatureCard
            color="#FEF9C3"
            icon={ClipboardList}
            title="Generate Practice Quizzes"
            body="Turn any topic into instant multiple-choice practice with auto-graded explanations."
          />
        </div>
      </section>
    </div>
  );
}

function FeatureCard({ color, icon: Icon, title, body }) {
  return (
    <div className="nb-card p-6 hover:-translate-y-1 hover:nb-shadow-lg transition-transform" style={{ backgroundColor: color }}>
      <div className="w-12 h-12 flex items-center justify-center bg-white nb-border rounded-lg mb-4">
        <Icon strokeWidth={2.5} className="w-6 h-6" />
      </div>
      <h3 className="font-heading text-xl font-bold mb-2">{title}</h3>
      <p className="text-sm text-[#3F3F46] leading-relaxed">{body}</p>
    </div>
  );
}
