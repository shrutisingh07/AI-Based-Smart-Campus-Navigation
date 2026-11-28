import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldPlus,
  User,
} from "lucide-react";
import { api } from "../services/api";
import { useAuth } from "../hooks/useAuth";

export default function AuthPage() {
  const { login, register, bootstrapAdmin, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState("login"); // 'login' | 'register' | 'forgot' | 'admin_setup'
  const [adminExists, setAdminExists] = useState(true);
  const [requiresSecret, setRequiresSecret] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [department, setDepartment] = useState("");
  const [studentIdCode, setStudentIdCode] = useState("");
  const [bootstrapSecret, setBootstrapSecret] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Forgot/Reset password state
  const [resetToken, setResetToken] = useState("");
  const [generatedTokenHint, setGeneratedTokenHint] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetStep, setResetStep] = useState("request"); // 'request' | 'confirm'

  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/dashboard", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    api
      .adminSetupStatus()
      .then((res) => {
        setAdminExists(Boolean(res.admin_exists));
        setRequiresSecret(Boolean(res.requires_bootstrap_secret));
      })
      .catch(() => {});
  }, []);

  const validateEmail = (val) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!validateEmail(email)) {
      setError("Please enter a valid email address.");
      return;
    }

    setSubmitting(true);
    try {
      if (tab === "login") {
        if (!password) {
          setError("Please enter your password.");
          setSubmitting(false);
          return;
        }
        const user = await login(email, password);
        navigate(user.role === "admin" ? "/admin" : "/dashboard");
      } else if (tab === "register") {
        if (fullName.trim().length < 2) {
          setError("Full name must be at least 2 characters.");
          setSubmitting(false);
          return;
        }
        if (password.length < 8) {
          setError("Password must be at least 8 characters long.");
          setSubmitting(false);
          return;
        }
        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          setSubmitting(false);
          return;
        }
        await register({
          full_name: fullName,
          email,
          password,
          department,
          student_id_code: studentIdCode,
        });
        navigate("/dashboard");
      } else if (tab === "admin_setup") {
        if (password.length < 8) {
          setError("Administrator password must be at least 8 characters long.");
          setSubmitting(false);
          return;
        }
        await bootstrapAdmin({
          full_name: fullName,
          email,
          password,
          bootstrap_secret: bootstrapSecret,
        });
        navigate("/admin");
      }
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setSubmitting(true);
    try {
      if (resetStep === "request") {
        if (!validateEmail(email)) {
          setError("Please enter a valid email address.");
          setSubmitting(false);
          return;
        }
        const res = await api.forgotPassword(email);
        setSuccessMsg(res.message);
        if (res.dev_reset_token) {
          setGeneratedTokenHint(res.dev_reset_token);
          setResetToken(res.dev_reset_token);
        }
        setResetStep("confirm");
      } else {
        if (newPassword.length < 8) {
          setError("New password must be at least 8 characters.");
          setSubmitting(false);
          return;
        }
        const res = await api.resetPassword({ token: resetToken, new_password: newPassword });
        setSuccessMsg(res.message);
        setResetStep("request");
        setTab("login");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="flex flex-col justify-between bg-gradient-to-br from-gcu-maroonDark via-gcu-maroon to-[#7A1E38] p-8 text-white lg:w-[44%] lg:p-12">
        <div>
          <div className="flex items-center gap-3.5">
            <img
              src="/gcu-logo.jpg"
              alt="Garden City University Logo"
              className="h-14 w-14 rounded-xl border-2 border-white/25 object-cover shadow-lg"
            />
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">GCU Navigate</h1>
              <p className="text-sm text-amber-200/90">Garden City University, Bengaluru</p>
            </div>
          </div>

          <div className="mt-10 space-y-5">
            <span className="inline-block rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-200">
              AI-Based Smart Campus Navigation System
            </span>
            <h2 className="text-3xl font-bold leading-tight sm:text-4xl">
              Find every block, lab, library, and campus facility with precision.
            </h2>
            <p className="text-sm leading-relaxed text-white/80 sm:text-base">
              Powered by verified campus GPS data, graph-based A* and SPFA pathfinding,
              live algorithm benchmarking, and a dataset-grounded voice & AI assistant.
            </p>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-3 border-t border-white/15 pt-6 text-xs text-white/80">
          <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
            <div className="text-lg font-bold text-white">75 Locations</div>
            <div>Mapped across GCU signboards & GPS</div>
          </div>
          <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
            <div className="text-lg font-bold text-amber-300">A* & SPFA</div>
            <div>Verified shortest-path navigation</div>
          </div>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex flex-1 items-center justify-center bg-[#FAF9F7] px-4 py-10 sm:px-8">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          {/* Tabs */}
          <div className="mb-6 flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold sm:text-sm">
            <button
              type="button"
              onClick={() => {
                setTab("login");
                setError("");
                setSuccessMsg("");
              }}
              className={`flex-1 rounded-lg py-2 transition ${
                tab === "login" ? "bg-white text-gcu-maroon shadow-sm" : "text-slate-600"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("register");
                setError("");
                setSuccessMsg("");
              }}
              className={`flex-1 rounded-lg py-2 transition ${
                tab === "register" ? "bg-white text-gcu-maroon shadow-sm" : "text-slate-600"
              }`}
            >
              Student Sign Up
            </button>
            {!adminExists && (
              <button
                type="button"
                onClick={() => {
                  setTab("admin_setup");
                  setError("");
                  setSuccessMsg("");
                }}
                className={`flex-1 rounded-lg px-2 py-2 transition ${
                  tab === "admin_setup"
                    ? "bg-gcu-amber text-white shadow-sm"
                    : "text-amber-700"
                }`}
              >
                First Admin Setup
              </button>
            )}
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {tab === "forgot" ? (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Reset Password</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {resetStep === "request"
                    ? "Enter your registered email to generate a 15-minute reset token."
                    : "Enter the reset token and your new password."}
                </p>
              </div>

              {resetStep === "request" ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@gardencity.university"
                      className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-gcu-maroon"
                    />
                  </div>
                </div>
              ) : (
                <>
                  {generatedTokenHint && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      Local Dev Token: <code className="font-mono font-bold">{generatedTokenHint}</code>
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Reset Token
                    </label>
                    <input
                      type="text"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 font-mono text-xs outline-none focus:border-gcu-maroon"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      New Password (min 8 chars)
                    </label>
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-gcu-maroon"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gcu-maroon text-sm font-semibold text-white transition hover:bg-gcu-maroonDark disabled:opacity-50"
              >
                <KeyRound className="h-4 w-4" />
                <span>
                  {submitting
                    ? "Processing..."
                    : resetStep === "request"
                    ? "Generate Reset Token"
                    : "Confirm Password Reset"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("login");
                  setResetStep("request");
                }}
                className="w-full text-center text-xs font-semibold text-slate-500 hover:text-gcu-maroon"
              >
                Back to Sign In
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {tab === "admin_setup" && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <div className="flex items-center gap-1.5 font-bold">
                    <ShieldPlus className="h-4 w-4" /> First-Time Administrator Setup
                  </div>
                  <p className="mt-1">
                    No administrator exists yet. Creating the first admin locks this setup endpoint permanently.
                  </p>
                </div>
              )}

              {(tab === "register" || tab === "admin_setup") && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your full name"
                      className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-gcu-maroon"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@gardencity.university"
                    className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-gcu-maroon"
                  />
                </div>
              </div>

              {tab === "register" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Department (optional)
                    </label>
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="e.g. CSE"
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-gcu-maroon"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      USN / ID (optional)
                    </label>
                    <input
                      type="text"
                      value={studentIdCode}
                      onChange={(e) => setStudentIdCode(e.target.value)}
                      placeholder="e.g. 22BTCS014"
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-gcu-maroon"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={tab === "login" ? "Enter password" : "Minimum 8 characters"}
                    className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-10 text-sm outline-none focus:border-gcu-maroon"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-2.5 rounded p-0.5 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {tab === "register" && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Confirm Password
                  </label>
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-gcu-maroon"
                  />
                </div>
              )}

              {tab === "admin_setup" && requiresSecret && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Bootstrap Secret (.env ADMIN_BOOTSTRAP_SECRET)
                  </label>
                  <input
                    type="password"
                    required
                    value={bootstrapSecret}
                    onChange={(e) => setBootstrapSecret(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-gcu-maroon"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="h-10 w-full rounded-xl bg-gcu-maroon text-sm font-semibold text-white shadow-sm transition hover:bg-gcu-maroonDark disabled:opacity-50"
              >
                {submitting
                  ? "Please wait..."
                  : tab === "login"
                  ? "Sign In to GCU Navigate"
                  : tab === "register"
                  ? "Create Student Account"
                  : "Create First Administrator"}
              </button>

              {tab === "login" && (
                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setTab("forgot");
                      setError("");
                      setSuccessMsg("");
                    }}
                    className="font-semibold text-gcu-maroon hover:underline"
                  >
                    Forgot password?
                  </button>
                  <span className="text-slate-400">Role-based JWT security</span>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
