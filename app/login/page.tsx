import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/sign-in";
import { hasDatabase } from "@/lib/db";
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
  if (!hasDatabase())
    return (
      <div className="sheet gate">
        <h1>Connect a database</h1>
        <p>
          The staff password is set, but there is nowhere to save bills yet. In your Vercel project, open Storage, add
          Turso and connect it to Production. Then redeploy.
        </p>
        <p className="muted">The app looks for TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.</p>
      </div>
    );
  return <SignInForm />;
}
