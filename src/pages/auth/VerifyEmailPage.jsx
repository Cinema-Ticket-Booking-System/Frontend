import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, CircleCheck, CircleX, Loader2, MailCheck } from "lucide-react";

import AuthShell from "../../components/auth/AuthShell";
import { cinemaService } from "../../services/cinemaService";

import atIcon from "../../assets/auth/at-icon.svg";
import arrowRightIcon from "../../assets/auth/arrow-right.svg";
import lockIcon from "../../assets/auth/lock-icon.svg";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = String(new URLSearchParams(window.location.search).get("token") || "").trim();

  const [status, setStatus] = useState("idle"); // idle | verifying | success | error
  const [message, setMessage] = useState("");
  const [resendEmail, setResendEmail] = useState("");
  const [resendState, setResendState] = useState("idle"); // idle | sending | sent | error
  const [resendMessage, setResendMessage] = useState("");
  const attemptedRef = useRef(false);

  useEffect(() => {
    if (attemptedRef.current) return;
    if (!token) {
      setStatus("error");
      setMessage("This verification link is missing its token.");
      return;
    }
    if (!TOKEN_PATTERN.test(token)) {
      setStatus("error");
      setMessage("This verification link is invalid or incomplete.");
      return;
    }
    attemptedRef.current = true;
    setStatus("verifying");
    cinemaService
      .verifyEmail(token)
      .then((res) => {
        setStatus("success");
        setMessage(res?.message || "Your email has been verified. You can now sign in.");
      })
      .catch((err) => {
        setStatus("error");
        setMessage(err?.message || "This verification link is invalid or has expired.");
      });
  }, [token]);

  const handleResend = async (event) => {
    event.preventDefault();
    const email = resendEmail.trim();
    if (!email) return;
    setResendState("sending");
    setResendMessage("");
    try {
      await cinemaService.resendVerification(email);
      setResendState("sent");
      setResendMessage(`If an unverified account exists for ${email}, a new verification link has been sent.`);
    } catch (err) {
      setResendState("error");
      setResendMessage(err?.message || "Unable to resend the verification email.");
    }
  };

  const title =
    status === "success"
      ? "Email verified"
      : status === "error"
        ? "Verification failed"
        : "Verifying your email";
  const description =
    status === "success"
      ? "Your CineLux account is ready to use."
      : status === "error"
        ? "We could not verify this link."
        : "Please wait while we confirm your verification link.";

  return (
    <AuthShell title={title} description={description} icon={MailCheck}>
      <div className="space-y-4">
        {status === "verifying" || status === "idle" ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-[#1E2638] bg-[#0B0E14] px-4 py-8 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#FFC174]" />
            <p className="text-sm text-[#94A3B8]">Verifying your email…</p>
          </div>
        ) : null}

        {status === "success" ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-6 text-center">
            <CircleCheck className="h-7 w-7 text-emerald-400" />
            <p className="text-sm text-emerald-200">{message}</p>
          </div>
        ) : null}

        {status === "error" ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-6 text-center">
            <CircleX className="h-7 w-7 text-rose-400" />
            <p className="text-sm text-rose-200">{message}</p>
          </div>
        ) : null}

        {status === "error" ? (
          <form onSubmit={handleResend} className="space-y-2">
            <label className="block space-y-1 text-xs">
              <span className="text-[#94A3B8]">Need a new link? Enter your email</span>
              <div className="relative">
                <img src={atIcon} alt="" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-60" />
                <input
                  type="email"
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[#1E2638] bg-[#161B26] py-2 pl-9 pr-3 text-sm text-[#F8FAFC] focus:border-[#F59E0B]/60 focus:outline-none"
                />
              </div>
            </label>
            <button
              type="submit"
              disabled={resendState === "sending" || resendState === "sent"}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-4 py-2.5 text-sm font-semibold text-[#0B0E14] hover:bg-[#FFC174] disabled:opacity-60"
            >
              {resendState === "sending" ? "Sending…" : resendState === "sent" ? "Sent — Check Email" : "Resend Verification"}
              <img src={arrowRightIcon} alt="" className="h-4 w-4" />
            </button>
            {resendMessage ? (
              <p className={`text-xs ${resendState === "error" ? "text-rose-300" : "text-emerald-300"}`}>{resendMessage}</p>
            ) : null}
          </form>
        ) : null}

        <Link to="/login" className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#1E2638] bg-[#161B26] px-4 py-2.5 text-sm font-medium text-[#F8FAFC] hover:border-[#F59E0B]/40">
          <img src={arrowRightIcon} alt="" className="h-4 w-4 rotate-180" />
          Back to Sign In
        </Link>
      </div>
    </AuthShell>
  );
}

