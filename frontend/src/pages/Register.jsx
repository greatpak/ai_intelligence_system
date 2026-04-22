import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GraduationCap, UserPlus } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    const res = await register(email, password, name);
    setSubmitting(false);
    if (!res.ok) setError(res.error);
    else navigate("/chat");
  };

  return (
    <div className="min-h-screen grid md:grid-cols-2">
      <div className="flex items-center justify-center p-6 sm:p-10 bg-[#FAFAFA] order-2 md:order-1">
        <form onSubmit={onSubmit} className="w-full max-w-md nb-card p-8" data-testid="register-form">
          <h1 className="font-heading text-3xl font-extrabold mb-2">Create account</h1>
          <p className="text-sm text-[#52525B] mb-6">Get instant access to Claude + GPT tutors.</p>

          <label className="text-xs font-bold uppercase tracking-widest" htmlFor="reg-name">Name</label>
          <input
            id="reg-name"
            data-testid="register-name-input"
            type="text"
            required
            className="nb-input mt-1 mb-4"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Morgan"
          />
          <label className="text-xs font-bold uppercase tracking-widest" htmlFor="reg-email">Email</label>
          <input
            id="reg-email"
            data-testid="register-email-input"
            type="email"
            required
            className="nb-input mt-1 mb-4"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@school.edu"
            autoComplete="email"
          />
          <label className="text-xs font-bold uppercase tracking-widest" htmlFor="reg-password">Password</label>
          <input
            id="reg-password"
            data-testid="register-password-input"
            type="password"
            required
            minLength={6}
            className="nb-input mt-1"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
            autoComplete="new-password"
          />

          {error && (
            <div data-testid="register-error" className="mt-4 p-3 bg-[#FEE2E2] nb-border rounded-lg text-sm font-semibold text-[#991B1B]">
              {error}
            </div>
          )}

          <button
            type="submit"
            data-testid="register-submit-btn"
            disabled={submitting}
            className="nb-btn bg-[#3B82F6] text-white w-full justify-center mt-6"
          >
            <UserPlus className="w-4 h-4" strokeWidth={2.5} />
            {submitting ? "Creating…" : "Create account"}
          </button>

          <div className="text-sm text-[#52525B] mt-6 text-center">
            Already have an account?{" "}
            <Link data-testid="go-login-link" to="/login" className="font-bold underline underline-offset-4 text-[#2563EB]">
              Log in
            </Link>
          </div>
        </form>
      </div>
      <div className="hidden md:flex items-center justify-center bg-[#FCE7F3] grid-bg border-l-2 border-[#09090B] p-10 order-1 md:order-2">
        <div className="max-w-md">
          <div className="w-14 h-14 flex items-center justify-center bg-white nb-border rounded-xl mb-6">
            <GraduationCap strokeWidth={2.5} className="w-7 h-7" />
          </div>
          <h2 className="font-heading text-3xl lg:text-4xl font-extrabold tracking-tight mb-4">
            Two AI tutors. <span className="bg-[#DBEAFE] nb-border rounded-lg px-2">One study session.</span>
          </h2>
          <p className="text-[#3F3F46] leading-relaxed">
            Every explanation, every quiz, every comparison — saved automatically so you can
            review any time.
          </p>
        </div>
      </div>
    </div>
  );
}
