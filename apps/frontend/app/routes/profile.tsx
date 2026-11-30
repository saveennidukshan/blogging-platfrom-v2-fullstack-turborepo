import type { Route } from "./+types/profile";
import { ProfilePage } from "~/pages/profile/ProfilePage";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Profile" },
    { name: "description", content: "Login to your account" },
  ];
}

export default function Login() {
  return <ProfilePage />;
}