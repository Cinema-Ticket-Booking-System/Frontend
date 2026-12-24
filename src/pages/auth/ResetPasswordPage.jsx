import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  CircleCheck,
  CircleX,
  EyeOff,
  KeyRound,
} from "lucide-react";

import AuthShell from "../../components/auth/AuthShell";
import { cinemaService } from "../../services/cinemaService";

import lockIcon from "../../assets/auth/lock-icon.svg";
import eyeIcon from "../../assets/auth/eye-icon.svg";
import arrowRightIcon from "../../assets/auth/arrow-right.svg";

const MIN_PASSWORD_LENGTH = 8;

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = String(searchParams.get("token") || "").trim();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await cinemaService.resetPassword({
        token,
        newPassword,
        confirmPassword,
      });
      setSuccessMessage(
        response?.message ||
          "Your password has been updated. Sign in with your new password.",
      );
    } catch (err) {
      setError(
        err?.message ||
          "We could not reset your password. Request a new link and try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!token) {
    return (
      <AuthShell
        title="Reset link missing"
        description="This URL does not include a reset token"
      >
        <div className="rounded-[8px] bg-rose-500/10 border border-rose-500/30 px-3 py-2.5 flex items-start gap-2">
          <CircleX className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
          <p className="text-[12px] leading-[18px] text-rose-200">
            Open the reset link from your email exactly as sent. Reset links
            expire after 15 minutes and can only be used once.
          </p>
        </div>

        <Link
          to="/forgot-password"
          className="w-full bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0E14] font-['Plus_Jakarta_Sans',Inter,sans-serif] font-bold text-[16px] leading-[22px] py-3 rounded-[8px] shadow-md flex items-center justify-center gap-2 transition"
        >
          Request a new link
        </Link>

        <Link
          to="/login"
          className="flex items-center justify-center gap-1.5 text-[12px] leading-[16px] text-[#94A3B8] hover:text-[#F8FAFC] transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Sign In
        </Link>
      </AuthShell>
    );
  }

  if (successMessage) {
    return (
      <AuthShell
        title="Password updated"
        description="Your CineLux passkey has been replaced"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-12 h-12 rounded-full bg-[#56E5A9]/10 border border-[#56E5A9]/30 flex items-center justify-center">
            <CircleCheck className="w-6 h-6 text-[#56E5A9]" />
          </div>
          <p className="text-[13px] leading-[20px] text-[#E1E2EB]">
            {successMessage}
          </p>
          <p className="text-[12px] leading-[18px] text-[#94A3B8]">
            The reset token is now invalid, and any new sign-in uses the new
            password.
          </p>
        </div>

        <Link
          to="/login"
          state={{
            notice: {
              title: "Password updated — sign in with your new passkey.",
              tag: "SECURITY",
            },
          }}
          className="w-full bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0E14] font-['Plus_Jakarta_Sans',Inter,sans-serif] font-bold text-[16px] leading-[22px] py-3 rounded-[8px] shadow-md flex items-center justify-center gap-2 transition"
        >
          Sign In to CineLux
          <img
            src={arrowRightIcon}
            alt=""
            className="w-[12px] h-[12px] shrink-0"
          />
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Set a new password"
      description="Choose a new passkey for your CineLux account"
    >
      <div className="flex items-center gap-2 rounded-[8px] bg-[#0B0E14] border border-[#1E2638] px-3 py-2">
        <KeyRound className="w-4 h-4 text-[#FFC174] shrink-0" />
        <div className="min-w-0">
          <p className="font-mono font-medium text-[11px] leading-[14px] tracking-[0.55px] uppercase text-[#94A3B8]">
            Reset token detected
          </p>
          <p className="font-mono text-[11px] leading-[14px] tracking-[0.44px] text-[#E1E2EB] truncate">
            {token.slice(0, 12)}…{token.slice(-4)}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-1">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="reset-new-password"
            className="flex items-center gap-1.5 font-['Plus_Jakarta_Sans',Inter,sans-serif] font-semibold text-[15px] leading-[22px] text-[#F8FAFC]"
          >
            <img
              src={lockIcon}
              alt=""
              className="w-[10.67px] h-[14px] shrink-0"
            />
            <span>New Password</span>
          </label>
          <div className="relative flex items-center">
            <input
              id="reset-new-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="••••••••••••"
              className="w-full bg-[#0B0E14] text-[#E1E2EB] placeholder:text-slate-600 font-mono font-semibold text-[13px] leading-[16px] tracking-[0.65px] pl-4 pr-10 py-2.5 rounded-[8px] border border-transparent focus:border-[#F59E0B]/60 focus:outline-none transition"
            />
            <button
              type="button"
              onClick={() => setShowPassword((previous) => !previous)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 p-1 text-[#94A3B8] hover:text-[#F8FAFC] transition cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <img src={eyeIcon} alt="" className="w-[16.5px] h-[11.25px]" />
              )}
            </button>
          </div>
          <p className="text-[11px] leading-[16px] text-[#94A3B8]">
            At least {MIN_PASSWORD_LENGTH} characters. Avoid reusing your
            previous password.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="reset-confirm-password"
            className="flex items-center gap-1.5 font-['Plus_Jakarta_Sans',Inter,sans-serif] font-semibold text-[15px] leading-[22px] text-[#F8FAFC]"
          >
            <img
              src={lockIcon}
              alt=""
              className="w-[10.67px] h-[14px] shrink-0"
            />
            <span>Confirm New Password</span>
          </label>
          <input
            id="reset-confirm-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="••••••••••••"
            className="w-full bg-[#0B0E14] text-[#E1E2EB] placeholder:text-slate-600 font-mono font-semibold text-[13px] leading-[16px] tracking-[0.65px] px-4 py-2.5 rounded-[8px] border border-transparent focus:border-[#F59E0B]/60 focus:outline-none transition"
          />
          {confirmPassword && confirmPassword !== newPassword && (
            <p className="text-[11px] leading-[16px] text-rose-300">
              Passwords do not match yet.
            </p>
          )}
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
              {isSubmitting ? "Updating password..." : "Reset Password"}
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
        <span className="text-[#94A3B8]">Link expired?</span>
        <Link
          to="/forgot-password"
          className="font-bold text-[#FFC174] hover:text-[#F59E0B] transition"
        >
          Request a new one
        </Link>
      </div>
    </AuthShell>
  );
}
