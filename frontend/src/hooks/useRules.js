import { useEffect, useState } from "react";
import api from "../api/client";

// Mirrors backend settings.LIBRESERVE; replaced by /api/rules/ once loaded.
export const DEFAULT_RULES = {
  open_time: "08:00",
  close_time: "20:00",
  slot_minutes: 30,
  max_booking_hours: 4,
  max_days_ahead: 14,
  max_upcoming_per_student: 3,
};

let cache = null;
let pending = null;

export default function useRules() {
  const [rules, setRules] = useState(cache || DEFAULT_RULES);
  useEffect(() => {
    if (cache) return;
    pending ??= api.get("/rules/").then((r) => (cache = { ...DEFAULT_RULES, ...r.data })).catch(() => DEFAULT_RULES);
    let alive = true;
    pending.then((r) => alive && setRules(r));
    return () => { alive = false; };
  }, []);
  return rules;
}
