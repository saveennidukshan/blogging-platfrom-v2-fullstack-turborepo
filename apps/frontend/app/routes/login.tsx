import { LoginPage } from "~/pages/login/LoginPage";
import type { Route } from "./+types/login";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Login to Account" },
    { name: "description", content: "Login to your account" },
  ];
}

export default function Login() {
  return <LoginPage />;
}