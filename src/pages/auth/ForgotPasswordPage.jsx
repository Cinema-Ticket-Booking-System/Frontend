import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, Inbox } from "lucide-react";

import AuthShell from "../../components/auth/AuthShell";
import { cinemaService } from "../../services/cinemaService";

import atIcon from "../../assets/auth/at-icon.svg";
import arrowRightIcon from "../../assets/auth/arrow-right.svg";
import lockIcon from "../../assets/auth/lock-icon.svg";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const location = useLocation();
  const [email, setEmail] = useState(
    () => location.state?.email || "",
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError("Enter a valid email address so we can send your reset link.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await cinemaService.forgotPassword({
        email: trimmedEmail,
      });
      setResult({ ...response, email: trimmedEmail });
    } catch (err) {
      setError(
        err?.message ||
          "We could not send the reset link. Please try again shortly.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (result) {
    return (
      <AuthShell
        title="Check your inbox"
        description="Password reset instructions are on the way"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-12 h-12 rounded-full bg-[#56E5A9]/10 border border-[#56E5A9]/30 flex items-center justify-center">
            <Inbox className="w-6 h-6 text-[#56E5A9]" />
          </div>
          <p className="text-[13px] leading-[20px] text-[#E1E2EB]">
            {result.message}
          </p>
          <p className="text-[12px] leading-[18px] text-[#94A3B8]">
            Requested for{" "}
            <span className="font-mono text-[#FFC174]">{result.email}</span>.
            The link expires in{" "}
            {Math.round((result.expiresInSeconds ?? 900) / 60)} minutes. Check
            your spam folder if it does not arrive.
          </p>
        </div>

        {result.demoResetToken && (
          <div className="rounded-[8px] border border-[#F59E0B]/30 bg-[#F59E0B]/5 p-3 flex flex-col gap-2">
            <span className="font-mono font-medium text-[11px] leading-[14px] tracking-[0.55px] uppercase text-[#FFC174]">
              Mock mode • no email sent
            </span>
            <p className="text-[12px] leading-[18px] text-[#94A3B8]">
              Open the generated reset link to test the new password screen.
            </p>
            <Link
              to={`/reset-password?token=${encodeURIComponent(result.demoResetToken)}`}
              className="text-[12px] font-semibold text-[#FFC174] hover:text-[#F59E0B] transition"
            >
              Open reset link →
            </Link>
          </div>
        )}

        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => {
              setResult(null);
              setError("");
            }}
            className="w-full bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0E14] font-['Plus_Jakarta_Sans',Inter,sans-serif] font-bold text-[16px] leading-[22px] py-3 rounded-[8px] shadow-md transition cursor-pointer"
          >
            Send to another email
          </button>
          <Link
            to="/login"
            className="flex items-center justify-center gap-1.5 text-[12px] leading-[16px] text-[#94A3B8] hover:text-[#F8FAFC] transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Sign In
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Forgot your passkey?"
      description="We will email you a single-use link to reset your password"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-2">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="forgot-email"
            className="flex items-center gap-1.5 font-['Plus_Jakarta_Sans',Inter,sans-serif] font-semibold text-[15px] leading-[22px] text-[#F8FAFC]"
          >
            <img
              src={atIcon}
              alt=""
              className="w-[13.33px] h-[13.33px] shrink-0"
            />
            <span>Email Address</span>
          </label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="alex.rivera@cinelux.com"
            className="w-full bg-[#0B0E14] text-[#E1E2EB] placeholder:text-slate-600 text-[14px] leading-[20px] px-4 py-2.5 rounded-[8px] border border-transparent focus:border-[#F59E0B]/60 focus:outline-none transition"
          />
          <p className="flex items-center gap-1.5 text-[11px] leading-[16px] text-[#94A3B8]">
            <img
              src={lockIcon}
              alt=""
              className="w-[9.33px] h-[12.25px] shrink-0"
            />
            Use the email registered on your CineLux account.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[8px] bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-[12px] text-rose-300"
          >
            {error}
          </div>
        )}

        <div className="pt-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-60 text-[#0B0E14] font-['Plus_Jakarta_Sans',Inter,sans-serif] font-bold text-[16px] leading-[22px] py-3 rounded-[8px] shadow-md flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <span>
              {isSubmitting ? "Sending reset link..." : "Send Reset Link"}
            </span>
            <img
              src={arrowRightIcon}
              alt=""
              className="w-[12px] h-[12px] shrink-0"
            />
          </button>
        </div>
      </form>

      <div className="flex items-center justify-center gap-1.5 text-[12px] leading-[16px]">
        <span className="text-[#94A3B8]">Remembered it?</span>
        <Link
          to="/login"
          className="font-bold text-[#FFC174] hover:text-[#F59E0B] transition"
        >
          Sign In
        </Link>
      </div>
    </AuthShell>
  );
}
