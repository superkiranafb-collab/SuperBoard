"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Mail,
  Lock,
  LogIn,
  Loader2,
  LayoutDashboard,
  Package,
  Wallet,
  BarChart3,
  ShieldCheck,
} from "lucide-react";

const DEMO_ACCOUNTS = [
  { role: "Admin", email: "admin@tajnova.com", password: "admin123" },
  { role: "Manager", email: "manager@tajnova.com", password: "manager123" },
  { role: "Staff", email: "staff@tajnova.com", password: "staff123" },
];

const FEATURES = [
  { icon: LayoutDashboard, text: "Real-time dashboard with sales & stock KPIs" },
  { icon: Package, text: "Inventory, sales orders & purchase management" },
  { icon: Wallet, text: "Invoices, payments and expense tracking" },
  { icon: BarChart3, text: "Reports, valuations and CSV exports" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@tajnova.com");
  const [password, setPassword] = useState("admin123");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed");
        setLoading(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Is the database running?");
      setLoading(false);
    }
  }

  function fillDemo(email: string, password: string) {
    setEmail(email);
    setPassword(password);
    setError("");
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-canvas">
      {/* Brand panel */}
      <div className="hidden lg:flex flex-col justify-between bg-brand-black text-white p-12 relative overflow-hidden">
        <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-[#12B76A]/25 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 w-96 h-96 rounded-full bg-[#444CE7]/25 blur-3xl" />
        <div className="relative">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-pastel-green flex items-center justify-center font-extrabold text-lg text-brand-black">
              T
            </div>
            <div>
              <p className="font-extrabold text-xl leading-none">TajNova</p>
              <p className="text-xs text-white/60 tracking-widest uppercase mt-1">
                ERP Suite
              </p>
            </div>
          </div>
        </div>

        <div className="relative space-y-8">
          <div>
            <h1 className="text-4xl font-extrabold leading-tight">
              Run your entire business
              <br />
              from one dashboard.
            </h1>
            <p className="text-white/60 mt-3 max-w-md">
              Inventory, sales, purchases, HR and finance — unified in a fast,
              secure ERP built on Next.js and PostgreSQL.
            </p>
          </div>
          <ul className="space-y-4">
            {FEATURES.map((f) => (
              <li key={f.text} className="flex items-center gap-3 text-sm">
                <span className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                  <f.icon size={17} className="text-brand-mint" />
                </span>
                <span className="text-white/85">{f.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/40 flex items-center gap-2">
          <ShieldCheck size={14} /> Secured with JWT sessions & bcrypt hashing
        </p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-pastel-green flex items-center justify-center font-extrabold text-brand-black">
              T
            </div>
            <p className="font-extrabold text-lg">TajNova ERP</p>
          </div>

          <h2 className="text-2xl font-extrabold text-ink-900">
            Welcome back
          </h2>
          <p className="text-sm text-ink-500 mt-1 mb-8">
            Sign in to your TajNova ERP account
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-ink-600 mb-1.5 uppercase tracking-wide">
                Email address
              </label>
              <div className="relative">
                <Mail
                  size={17}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-3 text-sm outline-none focus:border-brand-emerald focus:ring-2 focus:ring-brand-emerald/20 transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-600 mb-1.5 uppercase tracking-wide">
                Password
              </label>
              <div className="relative">
                <Lock
                  size={17}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400"
                />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-3 text-sm outline-none focus:border-brand-emerald focus:ring-2 focus:ring-brand-emerald/20 transition"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-brand-rose/10 border border-brand-rose/20 text-brand-rose text-sm px-4 py-3">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-brand-black hover:bg-ink-800 text-white font-semibold rounded-xl py-3 text-sm flex items-center justify-center gap-2 transition disabled:opacity-60 shadow-pill"
            >
              {loading ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <LogIn size={17} />
              )}
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-bold text-ink-600 uppercase tracking-wide mb-3">
              Demo accounts — click to fill
            </p>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((a) => (
                <button
                  key={a.email}
                  onClick={() => fillDemo(a.email, a.password)}
                  className="w-full flex items-center justify-between rounded-xl bg-canvas hover:bg-slate-200/70 px-3.5 py-2.5 text-left transition"
                >
                  <span>
                    <span className="block text-sm font-semibold text-ink-900">
                      {a.email}
                    </span>
                    <span className="block text-xs text-ink-500">
                      {a.password}
                    </span>
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-wide bg-brand-emerald/10 text-brand-emerald px-2.5 py-1 rounded-full">
                    {a.role}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
