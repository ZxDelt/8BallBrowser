import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/sign-in";
import { isConfigured, isStaff } from "@/lib/staff";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await isStaff()) redirect("/");
  if (!isConfigured())
    return (
      <div className="sheet gate">
        <h1>Set a staff password</h1>
        <p>
          In your Vercel project settings, add an environment variable called STAFF_PASSWORD with at least 12
          characters. Then redeploy.
        </p>
      </div>
    );
  return <SignInForm />;
}
