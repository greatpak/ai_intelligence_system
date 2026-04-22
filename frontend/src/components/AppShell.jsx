import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { GraduationCap, MessageSquare, Scale, ClipboardList, LogOut, LayoutDashboard, Brain, Clock } from "lucide-react";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, testid: "nav-dashboard" },
  { to: "/chat", label: "Tutor Chat", icon: MessageSquare, testid: "nav-chat" },
  { to: "/insights", label: "Insights", icon: Brain, testid: "nav-insights" },
  { to: "/study-plan", label: "Study Plan", icon: Clock, testid: "nav-plan" },
  { to: "/compare", label: "Compare AI", icon: Scale, testid: "nav-compare" },
  { to: "/quiz", label: "Quiz Me", icon: ClipboardList, testid: "nav-quiz" },
];

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      <header className="sticky top-0 z-30 bg-white border-b-2 border-[#09090B]">
        <div className="max-w-7xl mx-auto px-5 py-3 flex items-center gap-4">
          <Link to="/dashboard" className="flex items-center gap-2" data-testid="brand-link">
            <div className="w-10 h-10 flex items-center justify-center bg-[#FDE68A] nb-border rounded-lg">
              <GraduationCap strokeWidth={2.5} className="w-5 h-5" />
            </div>
            <div className="font-heading text-xl font-extrabold tracking-tight">StuMan</div>
          </Link>
          <nav className="hidden lg:flex items-center gap-1 ml-4">
            {navItems.map(({ to, label, icon: Icon, testid }) => (
              <NavLink
                key={to}
                to={to}
                data-testid={testid}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-transparent font-semibold text-sm transition-all ${
                    isActive
                      ? "bg-[#DBEAFE] border-[#09090B] nb-shadow"
                      : "hover:bg-[#F4F4F5] hover:border-[#09090B]"
                  }`
                }
              >
                <Icon strokeWidth={2.5} className="w-4 h-4" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-2 bg-[#F0FDF4] nb-border rounded-lg">
              <div className="w-7 h-7 bg-[#FDBA74] nb-border rounded-full flex items-center justify-center text-xs font-bold">
                {user?.name?.[0]?.toUpperCase() || "U"}
              </div>
              <span className="font-semibold text-sm truncate max-w-[140px]" data-testid="header-username">
                {user?.name}
              </span>
            </div>
            <button
              onClick={handleLogout}
              data-testid="logout-btn"
              className="nb-btn bg-white text-[#09090B] text-sm"
              title="Log out"
            >
              <LogOut strokeWidth={2.5} className="w-4 h-4" />
              <span className="hidden sm:inline">Log out</span>
            </button>
          </div>
        </div>
        <div className="lg:hidden border-t-2 border-[#09090B] bg-white">
          <div className="max-w-7xl mx-auto px-3 py-2 flex gap-2 overflow-x-auto">
            {navItems.map(({ to, label, icon: Icon, testid }) => (
              <NavLink
                key={to}
                to={to}
                data-testid={`${testid}-mobile`}
                className={({ isActive }) =>
                  `flex items-center gap-1 px-3 py-2 rounded-lg border-2 font-semibold text-xs transition-all whitespace-nowrap ${
                    isActive ? "bg-[#DBEAFE] border-[#09090B]" : "border-transparent hover:bg-[#F4F4F5]"
                  }`
                }
              >
                <Icon strokeWidth={2.5} className="w-4 h-4" />
                {label}
              </NavLink>
            ))}
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-5 py-6">{children}</main>
    </div>
  );
}
