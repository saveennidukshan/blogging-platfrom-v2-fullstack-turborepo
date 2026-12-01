
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import "./../login/LoginPage.css";
import "./ResetPasswordPage.css";

const API_URL = import.meta.env.VITE_API_BASE_URL;

export const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams();

  // Extract token from URL: /reset-password?token=YOUR_TOKEN
  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  // Password validation rules
  const passwordRules = {
    minLength: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };

  const isPasswordValid = Object.values(passwordRules).every(Boolean);

  const passwordsMatch =
    password.length > 0 && password === confirmPassword;

  const isFormValid =
    Boolean(token) && isPasswordValid && passwordsMatch;

  const handleResetPassword = async (
    e: React.FormEvent<HTMLFormElement>,
  ) => {
    e.preventDefault();

    if (!token || !isFormValid || loading) {
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/auth/reset-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          token,
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to reset your password.",
        );
      }

      setSubmitted(true);
      setPassword("");
      setConfirmPassword("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  // Invalid or missing token
  if (!token) {
    return (
      <div className="auth-layout">
        <main className="auth-main">
          <div className="auth-form-wrapper forgot-wrapper">
            <div className="form-heading">
              <h1>Invalid reset link</h1>
              <p>
                This password reset link is invalid or missing a token.
                Please request a new password reset link.
              </p>
            </div>

            <Link to="/forgot-password" className="forgot-back">
              Request a new link
            </Link>
          </div>
        </main>
      </div>
    );
  }

  // Password successfully reset
  if (submitted) {
    return (
      <div className="auth-layout">
        <main className="auth-main">
          <div className="auth-form-wrapper forgot-wrapper">
            <div className="form-heading">
              <h1>Password updated!</h1>
              <p>
                Your password has been successfully changed.
                You can now sign in using your new password.
              </p>
            </div>

            <Link to="/login" className="submit-btn">
              Continue to login
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="auth-layout">
      <main className="auth-main">
        <div className="auth-form-wrapper reset-wrapper">
          <div className="form-heading">
            <p className="eyebrow">ACCOUNT SECURITY</p>
            <h2>Set a new password</h2>
            <p>
              Choose a strong password that you haven't used before.
            </p>
          </div>

          <form onSubmit={handleResetPassword}>
            {/* New password */}
            <div className="field">
              <div className="field-heading">
                <label htmlFor="password">New password</label>
              </div>

              <div className="password-wrapper">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your new password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {/* Password requirements */}
            <div className="password-rules">
              <p>Your password must contain:</p>

              <ul>
                <li className={passwordRules.minLength ? "valid" : ""}>
                  At least 8 characters
                </li>
                <li className={passwordRules.uppercase ? "valid" : ""}>
                  One uppercase letter
                </li>
                <li className={passwordRules.lowercase ? "valid" : ""}>
                  One lowercase letter
                </li>
                <li className={passwordRules.number ? "valid" : ""}>
                  One number
                </li>
                <li className={passwordRules.special ? "valid" : ""}>
                  One special character
                </li>
              </ul>
            </div>

            {/* Confirm password */}
            <div className="field">
              <div className="field-heading">
                <label htmlFor="confirmPassword">
                  Confirm new password
                </label>
              </div>

              <div className="password-wrapper">
                <input
                  id="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Confirm your new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword((prev) => !prev)
                  }
                  aria-label={
                    showConfirmPassword
                      ? "Hide password"
                      : "Show password"
                  }
                >
                  {showConfirmPassword ? "Hide" : "Show"}
                </button>
              </div>

              {confirmPassword.length > 0 && (
                <p
                  className={
                    passwordsMatch
                      ? "password-match valid"
                      : "password-match invalid"
                  }
                >
                  {passwordsMatch
                    ? "Passwords match"
                    : "Passwords do not match"}
                </p>
              )}
            </div>

            {/* API error */}
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="submit-btn"
              disabled={!isFormValid || loading}
            >
              {loading ? "Updating password..." : "Reset password"}
            </button>
          </form>

          <p className="signup-text">
            Remember your password? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </main>
    </div>
  );
};
