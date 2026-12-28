import type { Metadata } from "next";
import { ChangePinForm, PinGate } from "@/components/pin";
import { HallForm, TypePanel } from "@/components/setup";
import { getSettings, getTables, getTypes } from "@/lib/db";
import { hasPin, unlockedFor } from "@/lib/owner";
import { requireStaff } from "@/lib/staff";

export const metadata: Metadata = { title: "Setup" };

export default async function SetupPage() {
  await requireStaff();
  if (!(await unlockedFor())) return <PinGate page="Setup" exists={await hasPin()} />;
  const [settings, types, tables] = await Promise.all([getSettings(), getTypes(), getTables()]);
  return (
    <div className="page">
      <h1>Setup</h1>
      <div className="setup-types">
        {types.map((type) => (
          <TypePanel key={type.kind} type={type} tables={tables.filter((t) => t.kind === type.kind)} />
        ))}
      </div>
      <HallForm settings={settings} />
      <ChangePinForm />
    </div>
  );
}
