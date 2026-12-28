import { Floor } from "@/components/floor";
import { businessDay } from "@/lib/billing";
import { getSettings, getTables, getTypes, takenOn } from "@/lib/db";
import { unlockedFor } from "@/lib/owner";
import { requireStaff } from "@/lib/staff";

export default async function FloorPage() {
  await requireStaff();
  const [remaining, settings, types, tables] = await Promise.all([unlockedFor(), getSettings(), getTypes(), getTables()]);
  const unlocked = remaining > 0;
  const now = Date.now();
  const { dayStartHour } = settings;
  return (
    <Floor
      hallName={settings.hallName}
      types={types}
      tables={tables}
      minMinutes={settings.minMinutes}
      discountLimit={settings.discountLimit}
      unlocked={unlocked}
      takenToday={unlocked ? await takenOn(businessDay(now, dayStartHour), dayStartHour) : null}
      serverNow={now}
    />
  );
}
