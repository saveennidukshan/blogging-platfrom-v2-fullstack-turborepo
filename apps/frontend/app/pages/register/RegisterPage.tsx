
import { useState } from "react";
import "./../login/LoginPage.css";
import "./RegisterPage.css";

import { NavLink, useNavigate } from "react-router";
import { ToastContainer } from "react-toastify/unstyled";
import { Bounce, toast } from "react-toastify";

const API_URL = import.meta.env.VITE_API_BASE_URL;

export const RegisterPage = () => {
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [processing, setProcessing] = useState(false);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Password validation rules
  const passwordRules = [
    {
      label: "At least 8 characters",
      valid: password.length >= 8,
    },
    {
      label: "One uppercase letter",
      valid: /[A-Z]/.test(password),
    },
    {
      label: "One lowercase letter",
      valid: /[a-z]/.test(password),
    },
    {
      label: "One number",
      valid: /[0-9]/.test(password),
    },
    {
      label: "One special character",
      valid: /[^A-Za-z0-9]/.test(password),
    },
  ];

  const isPasswordValid = passwordRules.every(
    (rule) => rule.valid,
  );

  const passwordsMatch =
    confirmPassword.length > 0 &&
    password === confirmPassword;

  const isFormValid =
    username.trim().length >= 3 &&
    email.trim().length > 0 &&
    isPasswordValid &&
    passwordsMatch;

  // Register API request
  const handleRegister = async (
    e: React.FormEvent<HTMLFormElement>,
  ) => {
    e.preventDefault();

    if (processing || !isFormValid) return;

    setProcessing(true);

    const userData = {
      username: username.trim(),
      email: email.trim(),
      password,
    };

    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(userData),
      });

      const body = await response.json();

      // Handle backend errors
      if (!response.ok) {
        toast.error(body.message || "Registration failed");
        return;
      }

      // Validate authentication response
      const accessToken =
        body?.data?.authentication?.accessToken;

      if (!accessToken || typeof accessToken !== "string") {
        throw new Error("Invalid authentication response");
      }

      // Store access token
      sessionStorage.setItem("accessToken", accessToken);

      toast.success("Account created successfully!");

      // Navigate after successful registration
      navigate("/profile", {
        replace: true,
      });

    } catch (error) {
      console.error("Registration error:", error);

      if (error instanceof TypeError) {
        toast.error(
          "Unable to connect to the server. Please try again.",
        );
      } else {
        toast.error(
          "Something went wrong. Please try again.",
        );
      }

    } finally {
      setProcessing(false);
    }
  };

  // Google OAuth handler
  const handleGoogleRegister = () => {
    // Integrate Google OAuth here
  };

  return (
    <main className="auth-layout">
      <section className="auth-main">
        <div className="auth-form-wrapper register-wrapper">

          {/* Heading */}
          <div className="form-heading">
            <span className="eyebrow">GET STARTED</span>

            <h2>Create an account</h2>

            <p>
              Join Folio and start sharing your stories.
            </p>
          </div>

          {/* Google Register */}
          <button
            type="button"
            className="google-btn"
            onClick={handleGoogleRegister}
            disabled={processing}
          >
            <svg viewBox="0 0 48 48" width="19" height="19">
              <path
                fill="#EA4335"
                d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.8-6.8C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5Z"
              />

              <path
                fill="#4285F4"
                d="M47 24.5c0-1.6-.2-3.1-.4-4.5H24v9h12.9c-.6 3-2.3 5.5-4.7 7.2l7.7 6C44.4 37.9 47 31.7 47 24.5Z"
              />

              <path
                fill="#FBBC05"
                d="M10.5 28.6A14.5 14.5 0 0 1 9.8 24c0-1.6.2-3.1.7-4.6l-8-6.2A23.9 23.9 0 0 0 0 24c0 3.9.9 7.6 2.6 10.8l7.9-6.2Z"
              />

              <path
                fill="#34A853"
                d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48Z"
              />
            </svg>

            Continue with Google
          </button>

          {/* Separator */}
          <div className="separator">
            <span>OR</span>
          </div>

          {/* Registration Form */}
          <form onSubmit={handleRegister}>

            {/* Username */}
            <div className="field">
              <label htmlFor="username">
                Username
              </label>

              <input
                id="username"
                name="username"
                type="text"
                placeholder="Choose a username"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                minLength={3}
                required
              />

              {username.length > 0 &&
                username.trim().length < 3 && (
                  <p className="field-error">
                    Username must contain at least 3 characters.
                  </p>
                )}
            </div>

            {/* Email */}
            <div className="field">
              <label htmlFor="email">
                Email address
              </label>

              <input
                id="email"
                name="email"
                type="email"
                placeholder="name@example.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            {/* Password */}
            <div className="field">
              <label htmlFor="password">
                Password
              </label>

              <div className="password-wrapper">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Create a password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((prev) => !prev)
                  }
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>

              {/* Password validation */}
              {password.length > 0 && (
                <div
                  className="password-rules"
                  aria-live="polite"
                >
                  {passwordRules.map((rule) => (
                    <div
                      key={rule.label}
                      className={`password-rule ${
                        rule.valid ? "valid" : ""
                      }`}
                    >
                      <span className="rule-icon">
                        {rule.valid ? "✓" : "○"}
                      </span>

                      {rule.label}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Confirm Password */}
            <div className="field">
              <label htmlFor="confirmPassword">
                Confirm password
              </label>

              <div className="password-wrapper">
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={
                    showConfirmPassword ? "text" : "password"
                  }
                  placeholder="Confirm your password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) =>
                    setConfirmPassword(e.target.value)
                  }
                  required
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword((prev) => !prev)
                  }
                >
                  {showConfirmPassword ? "Hide" : "Show"}
                </button>
              </div>

              {/* Password match feedback */}
              {confirmPassword.length > 0 && (
                <p
                  className={`password-match ${
                    passwordsMatch ? "valid" : "invalid"
                  }`}
                  aria-live="polite"
                >
                  {passwordsMatch
                    ? "✓ Passwords match"
                    : "Passwords do not match"}
                </p>
              )}
            </div>

            {/* Submit */}
            <button
              type="submit"
              className="submit-btn"
              disabled={!isFormValid || processing}
            >
              {processing ? (
                "Creating account..."
              ) : (
                <>
                  Create account <span>→</span>
                </>
              )}
            </button>

          </form>

          {/* Terms */}
          <p className="terms">
            By creating an account, you agree to our
            <a href="/terms"> Terms of Service </a>
            and
            <a href="/privacy"> Privacy Policy</a>.
          </p>

          {/* Login */}
          <p className="signup-text">
            Already have an account?{" "}
            <NavLink to="/login">
              Login
            </NavLink>
          </p>

        </div>
      </section>

      {/* Toast Notifications */}
      <ToastContainer
        position="top-right"
        autoClose={5000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick={false}
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="light"
        transition={Bounce}
      />
    </main>
  );
};
