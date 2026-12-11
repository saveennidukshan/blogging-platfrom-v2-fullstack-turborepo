import { ResetPasswordPage } from "~/pages/reset-password/ResetPasswordPage";
import type { Route } from "./+types/reset-password";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Create new password" },
    { name: "description", content: "Login to your account" },
  ];
}

export default function Login() {
  return <ResetPasswordPage />;
}