export type Kind = "pool" | "snooker";
export type Cloth = "green" | "blue" | "red" | "grey";
export const CLOTHS: Cloth[] = ["green", "blue", "red", "grey"];

export type TableType = { kind: Kind; label: string; rate: number };

export type OpenSession = {
  id: number;
  player: string;
  rate: number;
  limitMin: number | null;
  startedAt: number;
  pausedAt: number | null;
  pausedMs: number;
};

export type HallTable = {
  id: number;
  kind: Kind;
  name: string;
  cloth: Cloth;
  session: OpenSession | null;
};

export type Settings = { hallName: string; minMinutes: number; dayStartHour: number; discountLimit: number };

export type ClosedSession = {
  id: number;
  tableName: string;
  kind: Kind;
  player: string;
  rate: number;
  startedAt: number;
  endedAt: number;
  minutes: number;
  discount: number;
  paid: number;
  method: "cash" | "upi" | null;
  status: "paid" | "void";
};

export type Result = { ok: true } | { ok: false; error: string };
