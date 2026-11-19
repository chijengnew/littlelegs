import type { FormState } from "./form";
import { clearGuestPacking } from "./packingStorage";

const KEY = "littlelegs:flow:v1";

export type SpotInfo = {
  address: string | null;
  city: string | null;
  primary_type: string | null;
  location?: { lat: number; lng: number } | null;
};

export type StoredStop = {
  place_id: string;
  name: string;
  stay_minutes: number | null;
  default_stay_minutes?: number;
  spot?: SpotInfo;
};

export type StoredFlow = {
  form: FormState;
  queryId: string | null;
  submittedKey: string | null;
  selection: StoredStop[];
  ownerUid?: string | null;
  searched?: boolean;
  ordered?: boolean;
  step?: "conditions" | "candidates" | "plan";
  planMode?: "sort" | "check";
  dirty?: boolean;
  conditionStep?: number;
  returnToSummary?: boolean;
  edited?: boolean;
};

export function loadFlow(): StoredFlow | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as StoredFlow;
    if (!v || typeof v !== "object" || !v.form || !Array.isArray(v.selection)) return null;
    return v;
  } catch {
    return null;
  }
}

export function saveFlow(v: StoredFlow): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(v));
  } catch {
  }
}

export function clearFlow(): void {
  try {
    sessionStorage.removeItem(KEY);
    clearGuestPacking();
  } catch {
  }
}
