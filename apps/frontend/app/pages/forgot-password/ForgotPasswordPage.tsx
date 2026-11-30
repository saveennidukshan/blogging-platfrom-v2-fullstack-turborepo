
import { useState } from "react";
import "./../login/LoginPage.css";
import "./ForgotPasswordPage.css";
import { NavLink } from "react-router";

export const ForgotPasswordPage = () => {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setLoading(true);

    try {
      // TODO: Connect to your password reset API
      console.log("Password reset requested for:", email);

      setSubmitted(true);
    } catch (error) {
      console.error("Failed to request password reset:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-layout">
      <section className="auth-main">
        <div className="auth-form-wrapper forgot-wrapper">

          {!submitted ? (
            <>
              <div className="forgot-icon">
                <svg
                  width="25"
                  height="25"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m3 7 9 6 9-6" />
                </svg>
              </div>

              <div className="form-heading">
                <span className="eyebrow">ACCOUNT RECOVERY</span>
                <h2>Forgot password?</h2>
                <p>
                  No worries. Enter your email address and
                  we'll send you instructions to reset your password.
                </p>
              </div>

              <form onSubmit={handleSubmit}>
                <div className="field">
                  <label htmlFor="email">Email address</label>
                  <input
                    id="email"
                    type="email"
                    placeholder="name@example.com"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="submit-btn"
                  disabled={loading}
                >
                  {loading ? "Sending..." : "Send reset link"}
                  <span>→</span>
                </button>
              </form>

              <div className="forgot-back">
                <a href="/login">
                  <span>←</span> Back to sign in
                </a>
              </div>
            </>
          ) : (
            <div className="forgot-success">
              <div className="forgot-icon success-icon">
                <svg
                  width="25"
                  height="25"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </div>

              <span className="eyebrow">CHECK YOUR INBOX</span>

              <h2>Check your email</h2>

              <p>
                If an account exists for <strong>{email}</strong>,
                you'll receive instructions to reset your password.
              </p>

              <button
                type="button"
                className="submit-btn"
                onClick={() => setSubmitted(false)}
              >
                Try another email <span>→</span>
              </button>

              <div className="forgot-back">
                <NavLink to="/login"><span>←</span> Back to sign in</NavLink>
              </div>
            </div>
          )}

        </div>
      </section>
    </main>
  );
};
