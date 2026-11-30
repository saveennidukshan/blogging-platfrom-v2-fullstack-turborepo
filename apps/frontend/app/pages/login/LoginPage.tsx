
import { useState } from "react";
import "./LoginPage.css";

import { NavLink, useNavigate } from "react-router";
import { ToastContainer } from "react-toastify/unstyled";
import { Bounce, toast } from "react-toastify";

const API_URL = import.meta.env.VITE_API_BASE_URL;

export const LoginPage = () => {
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [processing, setProcessing] = useState(false);

  // Handle login form submission
  const handleLogin = async (
    e: React.FormEvent<HTMLFormElement>,
  ) => {
    e.preventDefault();

    if (processing) return;

    setProcessing(true);

    const formData = new FormData(e.currentTarget);

    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
        }),
      });

      // Safely parse the response
      const body = await response.json();

      if (!response.ok) {
        toast.error(body.message || "Invalid credentials");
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

      toast.success("Login successful!");

      // Navigate to profile
      navigate("/profile", {
        replace: true,
      });

    } catch (error) {
      console.error("Login error:", error);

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
  const handleGoogleLogin = () => {
    // Integrate Google OAuth here
  };

  return (
    <main className="auth-layout">
      <section className="auth-main">
        <div className="auth-form-wrapper">

          {/* Heading */}
          <div className="form-heading">
            <span className="eyebrow">WELCOME BACK</span>

            <h2>Login to your account</h2>

            <p>
              Enter your details to access your account.
            </p>
          </div>

          {/* Google Login */}
          <button
            type="button"
            className="google-btn"
            onClick={handleGoogleLogin}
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

          {/* Login Form */}
          <form onSubmit={handleLogin}>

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
                required
              />
            </div>

            {/* Password */}
            <div className="field">
              <div className="field-heading">
                <label htmlFor="password">
                  Password
                </label>

                <NavLink to="/forgot-password">
                  Forgot password?
                </NavLink>
              </div>

              <div className="password-wrapper">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((prev) => !prev)
                  }
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {/* Submit */}
            <button
              type="submit"
              className="submit-btn"
              disabled={processing}
            >
              {processing ? (
                "Signing in..."
              ) : (
                <>
                  Login <span>→</span>
                </>
              )}
            </button>
          </form>

          {/* Terms */}
          <p className="terms">
            By continuing, you agree to our
            <a href="/terms"> Terms of Service </a>
            and
            <a href="/privacy"> Privacy Policy</a>.
          </p>

          {/* Register */}
          <p className="signup-text">
            Don't have an account?{" "}
            <NavLink to="/register">
              Create an Account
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
