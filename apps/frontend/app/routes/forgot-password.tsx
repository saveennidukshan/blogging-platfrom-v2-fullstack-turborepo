import type { Route } from "./+types/forgot-password";
import { ForgotPasswordPage } from "~/pages/forgot-password/ForgotPasswordPage";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Reset your password" },
    { name: "description", content: "Login to your account" },
  ];
}

export default function Login() {
  return <ForgotPasswordPage />;
}