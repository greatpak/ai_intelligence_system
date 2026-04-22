import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { GraduationCap, LogIn, ExternalLink, Info, Key } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { moodleLogin, moodleTokenLogin, localLogin } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState("moodle"); // 'moodle' | 'token' | 'local'
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    let res;
    if (mode === "moodle") res = await moodleLogin(username, password);
    else if (mode === "token") res = await moodleTokenLogin(token);
    else res = await localLogin(username, password);
    setSubmitting(false);
    if (!res.ok) setError(res.error);
    else navigate("/dashboard");
  };

  return (
    <div className="min-h-screen grid md:grid-cols-2">
      <div className="hidden md:flex items-center justify-center bg-[#FEF9C3] grid-bg border-r-2 border-[#09090B] p-10">
        <div className="max-w-md">
          <div className="w-14 h-14 flex items-center justify-center bg-white nb-border rounded-xl mb-6">
            <GraduationCap strokeWidth={2.5} className="w-7 h-7" />
          </div>
          <h2 className="font-heading text-3xl lg:text-4xl font-extrabold tracking-tight mb-4">
            Sign in with <span className="bg-[#DBEAFE] nb-border rounded-lg px-2">Moodle</span>
          </h2>
          <p className="text-[#3F3F46] leading-relaxed">
            StuMan reads your Moodle courses, grades, and deadlines to give you a personal AI
            tutor that actually knows what you're studying.
          </p>
          <a
            href="https://moodle-209278-0.cloudclusters.net/my/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 mt-6 text-sm font-semibold underline underline-offset-4"
            data-testid="moodle-site-link"
          >
            Open Moodle portal <ExternalLink className="w-4 h-4" strokeWidth={2.5} />
          </a>
        </div>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10 bg-[#FAFAFA]">
        <form onSubmit={onSubmit} className="w-full max-w-md nb-card p-8" data-testid="login-form">
          <h1 className="font-heading text-3xl font-extrabold mb-2">Log in to StuMan</h1>
          <p className="text-sm text-[#52525B] mb-4">Choose how you want to connect to Moodle.</p>

          <div className="flex gap-2 mb-5 flex-wrap">
            <button
              type="button"
              onClick={() => setMode("moodle")}
              data-testid="mode-moodle"
              className={`nb-btn text-xs ${mode === "moodle" ? "bg-[#09090B] text-white" : "bg-white"}`}
            >
              Moodle login
            </button>
            <button
              type="button"
              onClick={() => setMode("token")}
              data-testid="mode-token"
              className={`nb-btn text-xs ${mode === "token" ? "bg-[#09090B] text-white" : "bg-white"}`}
            >
              <Key className="w-3 h-3" strokeWidth={2.5}/> Token
            </button>
            <button
              type="button"
              onClick={() => setMode("local")}
              data-testid="mode-local"
              className={`nb-btn text-xs ${mode === "local" ? "bg-[#09090B] text-white" : "bg-white"}`}
            >
              Admin
            </button>
          </div>

          {mode === "token" ? (
            <>
              <label className="text-xs font-bold uppercase tracking-widest" htmlFor="login-token">
                Moodle Web Services token
              </label>
              <input
                id="login-token"
                data-testid="login-token-input"
                type="text"
                required
                className="nb-input mt-1 font-mono text-sm"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="e.g. 4a61ba6080ffd3a157245da22775d015"
                autoComplete="off"
              />
              <div className="mt-3 flex gap-2 items-start p-3 bg-[#F0FDF4] nb-border rounded-lg text-xs">
                <Info className="w-4 h-4 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
                <span>
                  Get your token from Moodle → User menu → Preferences → User account → Security keys
                  → Moodle mobile web service.
                </span>
              </div>
            </>
          ) : (
            <>
              <label className="text-xs font-bold uppercase tracking-widest" htmlFor="login-username">
                {mode === "moodle" ? "Moodle username" : "Email"}
              </label>
              <input
                id="login-username"
                data-testid="login-username-input"
                type="text"
                required
                className="nb-input mt-1 mb-4"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={mode === "moodle" ? "your.moodle.username" : "you@example.com"}
                autoComplete="username"
              />
              <label className="text-xs font-bold uppercase tracking-widest" htmlFor="login-password">
                Password
              </label>
              <input
                id="login-password"
                data-testid="login-password-input"
                type="password"
                required
                className="nb-input mt-1"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
              />
              {mode === "moodle" && (
                <div className="mt-4 flex gap-2 items-start p-3 bg-[#F0FDF4] nb-border rounded-lg text-xs">
                  <Info className="w-4 h-4 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
                  <span>
                    We authenticate against your Moodle site and never store your password. Only a
                    scoped Web Services token is kept to fetch your learning data.
                  </span>
                </div>
              )}
            </>
          )}

          {error && (
            <div data-testid="login-error" className="mt-4 p-3 bg-[#FEE2E2] nb-border rounded-lg text-sm font-semibold text-[#991B1B]">
              {error}
            </div>
          )}

          <button
            type="submit"
            data-testid="login-submit-btn"
            disabled={submitting}
            className="nb-btn bg-[#3B82F6] text-white w-full justify-center mt-6"
          >
            <LogIn className="w-4 h-4" strokeWidth={2.5} />
            {submitting
              ? "Logging in…"
              : mode === "moodle"
              ? "Sign in with Moodle"
              : mode === "token"
              ? "Sign in with token"
              : "Log in"}
          </button>
        </form>
      </div>
    </div>
  );
}
