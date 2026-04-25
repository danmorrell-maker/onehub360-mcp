const TRUNCATE_HINT = "...[truncated]";

export function clampString(value: unknown, maxLen: number): unknown {
  if (typeof value !== "string") return value;
  if (value.length <= maxLen) return value;
  return value.slice(0, maxLen) + TRUNCATE_HINT;
}

export function clampDeep(value: unknown, maxLen: number): unknown {
  if (typeof value === "string") return clampString(value, maxLen);
  if (Array.isArray(value)) return value.map((v) => clampDeep(v, maxLen));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = clampDeep(v, maxLen);
    }
    return out;
  }
  return value;
}

export function asTextResult(payload: unknown, opts?: { maxStringLen?: number }) {
  const maxStringLen = opts?.maxStringLen ?? 4000;
  const clamped = clampDeep(payload, maxStringLen);
  const text = typeof clamped === "string" ? clamped : JSON.stringify(clamped, null, 2);
  return {
    content: [{ type: "text" as const, text }],
  };
}

export function asErrorResult(err: unknown) {
  const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const extra = (err as { status?: number; body?: unknown }) ?? {};
  const payload: Record<string, unknown> = { error: message };
  if (extra.status !== undefined) payload.status = extra.status;
  if (extra.body !== undefined) payload.body = extra.body;
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
    isError: true,
  };
}
