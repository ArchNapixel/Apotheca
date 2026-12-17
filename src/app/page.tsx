"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import { cn } from "@/lib/utils";
import {
  AUTH_LIMITS,
  FieldErrors,
  extractFieldErrors,
  signInSchema,
  signUpSchema,
} from "@/lib/validation/auth";
import {
  Pill,
  Mail,
  Lock,
  User,
  Store,
  Phone,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

type AuthMode = "sign-in" | "sign-up";

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("sign-in");

  // Shared fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Sign-up fields
  const [fullName, setFullName] = useState("");
  const [pharmacyName, setPharmacyName] = useState("");
  const [phone, setPhone] = useState("");

  // UI state
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const clearFieldError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setFormError("");
    setFieldErrors({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setFormError("");
    setFieldErrors({});

    if (mode === "sign-in") {
      const parsed = signInSchema.safeParse({ email, password });
      if (!parsed.success) {
        setFieldErrors(extractFieldErrors(parsed.error));
        return;
      }

      setLoading(true);
      try {
        const res = await authClient.signIn.email({
          email: parsed.data.email,
          password: parsed.data.password,
        });

        if (res.error) {
          setFormError(
            res.error.message || "Invalid email or password. Please try again."
          );
          return;
        }

        const routeRes = await fetch("/api/auth/post-login", {
          method: "POST",
        });
        const routeData = await routeRes.json().catch(() => ({}));
        if (!routeRes.ok) {
          setFormError(routeData.error || "Unable to complete sign-in.");
          return;
        }
        router.replace(routeData.redirectTo || "/app");
        router.refresh();
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : typeof err === "object" && err !== null && "message" in err
              ? String((err as { message: unknown }).message)
              : "";
        setFormError(msg || "Invalid email or password. Please try again.");
      } finally {
        setLoading(false);
      }
      return;
    }

    // Sign-Up mode
    const parsed = signUpSchema.safeParse({
      pharmacyName,
      fullName,
      phone,
      email,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      setFieldErrors(extractFieldErrors(parsed.error));
      return;
    }

    setLoading(true);
    try {
      const res = await authClient.signUp.email({
        email: parsed.data.email,
        password: parsed.data.password,
        name: parsed.data.fullName,
      });

      if (res.error) {
        setFormError(
          res.error.message || "Unable to create account. Please try again."
        );
        return;
      }

      const routeRes = await fetch("/api/auth/post-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pharmacyName: parsed.data.pharmacyName,
          phone: parsed.data.phone, // Normalized +639XXXXXXXXX
        }),
      });
      const routeData = await routeRes.json().catch(() => ({}));
      if (!routeRes.ok) {
        if (routeData.fieldErrors) {
          setFieldErrors(routeData.fieldErrors);
        }
        setFormError(
          routeData.error || "Unable to finish setting up your pharmacy."
        );
        return;
      }

      router.replace(routeData.redirectTo || "/app");
      router.refresh();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === "object" && err !== null && "message" in err
            ? String((err as { message: unknown }).message)
            : "";
      setFormError(msg || "Unable to create account. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const inputClass = (field: string, extra?: string) =>
    cn(
      "w-full py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 transition-colors",
      fieldErrors[field]
        ? "border-red-400 focus:border-red-500 focus:ring-red-500/15 bg-red-50/30"
        : "border-slate-200 focus:border-emerald-500 focus:ring-emerald-500/15 bg-white",
      extra
    );

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-slate-50">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white p-12">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-500/30">
            <Pill className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="text-xl font-bold tracking-tight">Apotheca</div>
            <div className="text-[11px] font-medium uppercase tracking-widest text-emerald-400">
              Pharmacy Cloud POS &amp; Inventory
            </div>
          </div>
        </div>

        <div className="max-w-md space-y-5">
          <h1 className="text-3xl font-bold leading-tight">
            Built for independent pharmacies in Davao City.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Fast counter checkout, FEFO batch &amp; expiry tracking, multi-unit
            selling (piece, blister, box), and BIR-ready SC/PWD sales records in
            one clean cloud system.
          </p>

          <div className="space-y-3 pt-2 text-xs text-slate-300">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Unified workspace for Owners, Pharmacists, and Cashiers</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Real-time batch expiry &amp; low-stock alerts</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Isolated multi-tenant cloud database on Neon Postgres</span>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-500">
          © {new Date().getFullYear()} Apotheca. All rights reserved.
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex flex-col justify-center items-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden items-center gap-2.5 mb-8">
            <div className="w-9 h-9 rounded-xl bg-emerald-500 flex items-center justify-center">
              <Pill className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 leading-tight">
                Apotheca
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600">
                Pharmacy Cloud POS
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 mb-6">
              <button
                type="button"
                onClick={() => switchMode("sign-in")}
                className={cn(
                  "py-2 text-xs font-semibold rounded-lg transition-all",
                  mode === "sign-in"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-700"
                )}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode("sign-up")}
                className={cn(
                  "py-2 text-xs font-semibold rounded-lg transition-all",
                  mode === "sign-up"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-700"
                )}
              >
                Register Pharmacy
              </button>
            </div>

            <div className="mb-6">
              <h2 className="text-2xl font-bold text-slate-900">
                {mode === "sign-in" ? "Welcome back" : "Create your account"}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                {mode === "sign-in"
                  ? "Sign in with your Apotheca credentials to continue."
                  : "Start your pharmacy workspace with a 14-day free trial."}
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {mode === "sign-up" && (
                <>
                  <div>
                    <label
                      htmlFor="pharmacyName"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Pharmacy Name <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="pharmacyName"
                        type="text"
                        required
                        maxLength={AUTH_LIMITS.pharmacyNameMax}
                        aria-invalid={Boolean(fieldErrors.pharmacyName)}
                        value={pharmacyName}
                        onChange={(e) => {
                          setPharmacyName(e.target.value);
                          clearFieldError("pharmacyName");
                        }}
                        placeholder="e.g., Davao Care Pharmacy"
                        className={inputClass("pharmacyName", "pl-10 pr-4")}
                      />
                    </div>
                    {fieldErrors.pharmacyName && (
                      <p className="mt-1 text-xs text-red-600">
                        {fieldErrors.pharmacyName}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="fullName"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Owner Full Name <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="fullName"
                          type="text"
                          required
                          maxLength={AUTH_LIMITS.fullNameMax}
                          aria-invalid={Boolean(fieldErrors.fullName)}
                          value={fullName}
                          onChange={(e) => {
                            setFullName(e.target.value);
                            clearFieldError("fullName");
                          }}
                          placeholder="Full name"
                          className={inputClass("fullName", "pl-10 pr-3")}
                        />
                      </div>
                      {fieldErrors.fullName && (
                        <p className="mt-1 text-xs text-red-600">
                          {fieldErrors.fullName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="phone"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        PH Mobile Number <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="phone"
                          type="tel"
                          required
                          maxLength={AUTH_LIMITS.phoneInputMax}
                          aria-invalid={Boolean(fieldErrors.phone)}
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value);
                            clearFieldError("phone");
                          }}
                          placeholder="0917-123-4567"
                          className={inputClass("phone", "pl-10 pr-3")}
                        />
                      </div>
                      {fieldErrors.phone && (
                        <p className="mt-1 text-xs text-red-600">
                          {fieldErrors.phone}
                        </p>
                      )}
                    </div>
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="email"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Email Address <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={AUTH_LIMITS.emailMax}
                    aria-invalid={Boolean(fieldErrors.email)}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearFieldError("email");
                    }}
                    placeholder="name@pharmacy.ph"
                    className={inputClass("email", "pl-10 pr-4")}
                  />
                </div>
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password <span className="text-red-500">*</span>
                  </label>
                  {mode === "sign-in" && (
                    <Link
                      href="/forgot-password"
                      className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
                    >
                      Forgot password?
                    </Link>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      mode === "sign-in" ? "current-password" : "new-password"
                    }
                    required
                    minLength={mode === "sign-up" ? AUTH_LIMITS.passwordMin : 1}
                    maxLength={AUTH_LIMITS.passwordMax}
                    aria-invalid={Boolean(fieldErrors.password)}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearFieldError("password");
                    }}
                    placeholder={
                      mode === "sign-in"
                        ? "Enter your password"
                        : "8–64 chars, include a letter & number"
                    }
                    className={inputClass("password", "pl-10 pr-11")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="mt-1 text-xs text-red-600">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              {mode === "sign-up" && (
                <div>
                  <label
                    htmlFor="confirmPassword"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Confirm Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      maxLength={AUTH_LIMITS.passwordMax}
                      aria-invalid={Boolean(fieldErrors.confirmPassword)}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        clearFieldError("confirmPassword");
                      }}
                      placeholder="Re-enter your password"
                      className={inputClass("confirmPassword", "pl-10 pr-11")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword
                          ? "Hide confirm password"
                          : "Show confirm password"
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.confirmPassword && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.confirmPassword}
                    </p>
                  )}
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold text-sm shadow-sm flex items-center justify-center gap-2 transition-colors"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {mode === "sign-in" ? "Signing in..." : "Creating account..."}
                  </>
                ) : (
                  <>
                    {mode === "sign-in" ? "Sign In" : "Create Pharmacy Account"}
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
