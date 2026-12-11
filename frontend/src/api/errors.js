/** Turn an axios error into one readable sentence for the UI. */
export function errorMessage(err, fallback = "Something went wrong. Please try again.") {
  if (!err?.response) {
    return err?.code === "ECONNABORTED"
      ? "The server took too long to respond. Please try again."
      : "Can't reach the server. Check your connection, or make sure the backend is running.";
  }
  const { status, data } = err.response;
  if (status === 429) return "Too many attempts. Please wait a minute and try again.";
  if (status >= 500) return "The server ran into a problem. Please try again in a moment.";
  if (!data || typeof data !== "object") return fallback;

  const first = (v) => (Array.isArray(v) ? first(v[0]) : typeof v === "object" && v ? first(Object.values(v)[0]) : v);
  if (data.detail) return String(first(data.detail));
  if (data.non_field_errors) return String(first(data.non_field_errors));
  const [field, value] = Object.entries(data)[0] || [];
  if (field) return `${humanize(field)}: ${first(value)}`;
  return fallback;
}

/** Field-level errors keyed by field name (first message each). */
export function fieldErrors(err) {
  const data = err?.response?.data;
  if (!data || typeof data !== "object" || err.response.status !== 400) return {};
  const out = {};
  for (const [k, v] of Object.entries(data)) {
    if (k === "detail" || k === "errors" || k === "non_field_errors") continue;
    out[k] = Array.isArray(v) ? String(v[0]) : String(v);
  }
  return out;
}

function humanize(field) {
  return field.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
