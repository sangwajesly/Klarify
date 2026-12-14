import React, { useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { Mail, Phone, Lock, User, ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import Layout from "../components/Layout";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";

const isPhone = (value) => /^[+\d]/.test(value.trim()) && !value.includes("@");

const normalizePhone = (value) => {
  const digits = value.replace(/\s|-/g, "").trim();
  if (digits.startsWith("+")) return digits;
  return "+237" + digits.replace(/^0+/, "");
};

const SignUp = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { signUp, signUpWithPhone, signInWithOAuthProvider, user } = useAuth();
  const { t } = useLanguage();

  const returnTo = location.state?.from || sessionStorage.getItem("post_login_redirect") || "/flow";

  const [formData, setFormData] = useState({
    fullName: "",
    identifier: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [confirmedEmail, setConfirmedEmail] = useState("");

  const usingPhone = isPhone(formData.identifier);

  React.useEffect(() => {
    if (user) {
      sessionStorage.removeItem("post_login_redirect");
      navigate(returnTo, { replace: true });
    }
  }, [user, navigate, returnTo]);

  const handleGoogleSignUp = async () => {
    setError("");
    setGoogleLoading(true);
    try {
      if (returnTo && returnTo !== "/flow") {
        sessionStorage.setItem("post_login_redirect", returnTo);
      }
      await signInWithOAuthProvider("google", returnTo);
    } catch (err) {
      setError(err.message || "Could not continue with Google. Please try again.");
      setGoogleLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const validateForm = () => {
    if (!formData.fullName.trim()) {
      setError(t("auth.signUp.errors.fullName"));
      return false;
    }
    if (!formData.identifier.trim()) {
      setError(t("auth.errors.enterIdentifier"));
      return false;
    }
    if (usingPhone) {
      const digits = formData.identifier.replace(/\D/g, "");
      if (digits.length < 9) {
        setError(t("auth.errors.invalidPhone"));
        return false;
      }
    } else {
      if (!formData.identifier.includes("@")) {
        setError(t("auth.errors.invalidEmail"));
        return false;
      }
    }
    if (formData.password.length < 6) {
      setError(t("auth.signUp.errors.passwordLength"));
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!validateForm()) return;

    setLoading(true);
    try {
      if (usingPhone) {
        const phone = normalizePhone(formData.identifier);
        const { session } = await signUpWithPhone(
          phone,
          formData.password,
          formData.fullName,
        );
        if (session) {
          sessionStorage.removeItem("post_login_redirect");
          navigate(returnTo, { replace: true });
        } else {
          setError(t("auth.signUp.messages.accountCreated"));
        }
      } else {
        const { session } = await signUp(
          formData.identifier,
          formData.password,
          formData.fullName,
        );
        if (session) {
          sessionStorage.removeItem("post_login_redirect");
          navigate(returnTo, { replace: true });
        } else {
          // Supabase sent a confirmation email : show the check-your-email screen
          setConfirmedEmail(formData.identifier);
          setConfirmationSent(true);
        }
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          err.message ||
          t("auth.errors.loginFailed"),
      );
    } finally {
      setLoading(false);
    }
  };

  const passwordStrength = () => {
    let s = 0;
    if (formData.password.length >= 6) s++;
    if (/[A-Z]/.test(formData.password)) s++;
    if (/[0-9]/.test(formData.password)) s++;
    if (/[^A-Za-z0-9]/.test(formData.password)) s++;
    return s;
  };

  // ── Email confirmation sent screen ──────────────────────────────────────────
  if (confirmationSent) {
    return (
      <Layout noPadding={true} hideFooter={true}>
        <div className="w-full h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950 flex items-center justify-center px-4 py-12 relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-secondary-100/30 via-transparent to-transparent pointer-events-none" />
          <div className="relative z-10 w-full max-w-sm text-center">
            <div className="w-20 h-20 rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-secondary-600 dark:text-secondary-400 flex items-center justify-center mx-auto mb-8 shadow-sm">
              <Mail size={32} />
            </div>
            <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white mb-3 tracking-tight">
              {t("auth.signUp.confirmEmail.heading")}
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed mb-2">
              {t("auth.signUp.confirmEmail.sentTo")}
            </p>
            <p className="text-secondary-600 dark:text-secondary-400 font-bold text-sm mb-6 break-all">
              {confirmedEmail}
            </p>
            <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed mb-8">
              {t("auth.signUp.confirmEmail.instruction")}
            </p>
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-2 w-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm py-4 rounded-2xl transition-colors duration-200"
            >
              {t("auth.signUp.confirmEmail.goToSignIn")}{" "}
              <ArrowRight size={16} />
            </Link>
            <button
              onClick={() => {
                setConfirmationSent(false);
                setError("");
              }}
              className="mt-6 text-slate-500 dark:text-slate-400 font-bold hover:text-secondary-600 dark:text-secondary-400 text-xs transition-colors w-full"
            >
              {t("auth.signUp.confirmEmail.useDifferent")}
            </button>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout noPadding={true} hideFooter={true}>
      <div className="w-full flex h-[calc(100vh-3.5rem)] overflow-hidden">
        
        {/* ── Left Side (Branding/Visual) ── */}
        <div className="hidden lg:flex w-1/2 bg-slate-900 text-white flex-col justify-between p-12 relative">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,_var(--tw-gradient-stops))] from-blue-500/20 via-slate-900 to-slate-900 pointer-events-none" />
          
          <Link to="/" className="relative z-10 inline-block group" aria-label="Klarify Home">
            <img
              src="/klarify-logo-white.png"
              alt="Klarify Logo"
              className="h-10 w-auto group-hover:scale-105 transition-transform"
            />
          </Link>

          <div className="relative z-10 max-w-md">
            <h2 className="text-4xl font-extrabold tracking-tight mb-4 leading-tight">
              Start your journey with us.
            </h2>
            <p className="text-slate-400 text-lg">
              Create an account to save programs, track your progress, and get personalized recommendations based on your unique profile.
            </p>
          </div>
        </div>

        {/* ── Right Side (Form) ── */}
        <div className="w-full lg:w-1/2 bg-slate-50 dark:bg-slate-950 relative overflow-y-auto">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-secondary-100/30 via-transparent to-transparent pointer-events-none" />

          <div className="min-h-full grid px-6 py-12">
            <div className="relative z-10 w-full max-w-sm m-auto">
            {/* Header */}
            <div className="flex flex-col items-center lg:items-start mb-8 text-center lg:text-left">
              <Link to="/" className="mb-4 lg:hidden inline-block" aria-label="Klarify Home">
                <img
                  src="/klarify-logo.png"
                  alt="Klarify Logo"
                  className="h-8 w-auto block dark:hidden"
                />
                <img
                  src="/klarify-logo-white.png"
                  alt="Klarify Logo"
                  className="h-8 w-auto hidden dark:block"
                />
              </Link>
              <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight lg:text-4xl">
                {t("auth.signUp.createAccount") || "Create an account"}
              </h1>
              <p className="text-slate-500 dark:text-slate-400 text-sm mt-2 font-medium">
                {t("auth.signUp.joinCommunity")}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-[2rem] p-6 sm:p-8 shadow-sm">
            {error && (
              <div className="mb-5 p-3.5 bg-red-50 border border-red-100 rounded-2xl">
                <p className="text-red-600 text-xs sm:text-sm font-medium text-center">{error}</p>
              </div>
            )}

            {/* 1-Tap Google Sign-Up (Fastest for Android Smartphone Users) */}
            <button
              type="button"
              onClick={handleGoogleSignUp}
              disabled={googleLoading || loading}
              className="w-full py-3.5 px-4 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-2.5 text-sm font-bold text-slate-800 dark:text-white transition-all shadow-2xs cursor-pointer disabled:opacity-50"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
              ) : (
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
              )}
              <span>Continue with Google (Fastest)</span>
            </button>

            <div className="my-5 flex items-center gap-3">
              <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Or with Phone / Email
              </span>
              <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2">
                  {t("auth.signUp.nameLabel")}
                </label>
                <div className="relative">
                  <User
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                    size={18}
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    name="fullName"
                    value={formData.fullName}
                    onChange={handleChange}
                    placeholder={t("auth.signUp.namePlaceholder")}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-2xl pl-12 pr-4 py-3.5 text-slate-900 dark:text-white font-medium text-sm focus:outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/10 transition-all placeholder:text-slate-400 placeholder:font-normal"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2">
                  {t("auth.identifierLabel")}
                </label>
                <div className="relative">
                  {usingPhone ? (
                    <Phone
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary-600 dark:text-secondary-400"
                      size={18}
                      aria-hidden="true"
                    />
                  ) : (
                    <Mail
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                      size={18}
                      aria-hidden="true"
                    />
                  )}
                  <input
                    type="text"
                    name="identifier"
                    value={formData.identifier}
                    onChange={handleChange}
                    placeholder={t("auth.identifierPlaceholder")}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-2xl pl-12 pr-4 py-3.5 text-slate-900 dark:text-white font-medium text-sm focus:outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/10 transition-all placeholder:text-slate-400 placeholder:font-normal"
                  />
                </div>
                {usingPhone && (
                  <p className="text-xs text-secondary-600 dark:text-secondary-400 font-medium mt-2 flex items-center gap-1.5">
                    <Phone size={14} /> {t("auth.signUp.phoneNote")}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2">
                  {t("auth.passwordLabel")}
                </label>
                <div className="relative">
                  <Lock
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                    size={18}
                    aria-hidden="true"
                  />
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="••••••••"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-2xl pl-12 pr-11 py-3.5 text-slate-900 dark:text-white font-medium text-sm focus:outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/10 transition-all placeholder:text-slate-400 placeholder:font-normal"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:text-slate-400 transition-colors"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {formData.password && (
                  <div className="mt-3 flex gap-1.5">
                    {[...Array(4)].map((_, i) => (
                      <div
                        key={i}
                        className={`h-1.5 flex-1 rounded-full transition-colors ${i < passwordStrength() ? "bg-secondary-500" : "bg-slate-100 dark:bg-slate-800"}`}
                      />
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={loading || googleLoading}
                className="w-full bg-primary-500 hover:bg-primary-600 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm py-3.5 rounded-2xl transition-colors duration-200 flex items-center justify-center gap-2 mt-4 cursor-pointer"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="animate-spin h-4 w-4" />
                    {usingPhone
                      ? t("auth.signUp.sendingCode")
                      : t("auth.signUp.creating")}
                  </span>
                ) : (
                  <>
                    {t("auth.createAccount")}
                    <ArrowRight size={16} />
                  </>
                )}
              </button>

              <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
                By creating an account, you agree to Klarify&apos;s{" "}
                <Link to="/terms" className="text-primary-600 dark:text-secondary-400 font-semibold hover:underline">
                  {t("auth.termsLabel")}
                </Link>{" "}
                {t("auth.and")}{" "}
                <Link to="/privacy" className="text-primary-600 dark:text-secondary-400 font-semibold hover:underline">
                  {t("auth.privacyLabel")}
                </Link>
                .
              </p>
            </form>

            <div className="my-6 flex items-center gap-4">
              <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
              <span className="text-slate-400 text-xs font-bold uppercase tracking-wider">
                {t("auth.signUp.alreadyHaveAccount")}
              </span>
              <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
            </div>

            <Link
              to="/login"
              state={location.state}
              className="w-full bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-sm py-3.5 rounded-2xl transition-all duration-200 flex items-center justify-center"
            >
              {t("auth.signIn")}
            </Link>
          </div>

          <p className="text-center text-slate-500 dark:text-slate-400 font-medium text-xs mt-5">
            Represent a school, company, or teach a skill?{" "}
            <Link
              to="/partner/register"
              className="text-primary-600 dark:text-secondary-400 font-bold hover:underline"
            >
              Register as a Partner &rarr;
            </Link>
          </p>
        </div>
        </div>
      </div>
      </div>
    </Layout>
  );
};

export default SignUp;
