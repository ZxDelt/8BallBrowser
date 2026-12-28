import type { Metadata, Viewport } from "next";
import { Baloo_2, Mukta } from "next/font/google";
import { Nav } from "@/components/nav";
import { LockButton } from "@/components/pin";
import { getSettings } from "@/lib/db";
import { unlockedFor } from "@/lib/owner";
import { isStaff } from "@/lib/staff";
import "./globals.css";

const display = Baloo_2({ subsets: ["latin", "latin-ext"], weight: ["600", "700"], variable: "--font-display" });
const body = Mukta({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "700"], variable: "--font-body" });

export const dynamic = "force-dynamic";
export const viewport: Viewport = { themeColor: "#ecdcc0" };

export async function generateMetadata(): Promise<Metadata> {
  const { hallName } = (await isStaff()) ? await getSettings() : { hallName: "Pool hall" };
  return { robots: { index: false, follow: false }, title: { default: hallName, template: `%s · ${hallName}` } };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Signed-out visitors learn nothing about the hall, and the sign-in page works even with no database.
  const staff = await isStaff();
  const remainingMs = staff ? await unlockedFor() : 0;
  return (
    <html lang="en-IN" className={`${display.variable} ${body.variable}`}>
      <body>
        <header className="top">
          <p className="hall">{staff ? (await getSettings()).hallName : "Pool hall"}</p>
          <div className="top-right">
            {staff && <Nav />}
            {remainingMs > 0 && <LockButton remainingMs={remainingMs} />}
          </div>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
