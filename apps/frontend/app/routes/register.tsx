import type { Route } from "./+types/register";
import { RegisterPage } from "~/pages/register/RegisterPage";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Create an Account" },
    { name: "description", content: "Login to your account" },
  ];
}

export default function Register() {
  return <RegisterPage />;
}