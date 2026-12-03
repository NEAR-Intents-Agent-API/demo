import type { AgentApiError, ApiErrorLayer } from "@near-intents-agent-api/sdk";

/**
 * Non-secret facts that explain an API refusal, forwarded from the BFF to the browser.
 *
 * Only these fields ever cross the wire: raw provider text, API `detail` strings, keys and tokens
 * are never forwarded. Snake_case matches the Agent API and the MCP tool errors.
 */
export type ErrorDetails = {
  /** Which layer refused: the API's `layer`, which picks the guidance for a code the app has no text for. */
  layer?: ApiErrorLayer;
  /** True when the same request under the same idempotency key can succeed. Absent proves nothing. */
  retryable?: true;
  /** ISO time the same request can be sent again (throttles, quotas, schedule windows). */
  available_at?: string;
  /** USD left in the tightest budget window, as a plain decimal string. */
  budget_remaining_usd?: string;
  /** JSON pointer to the signed field a mismatch refusal is about (the API's `source.pointer`). */
  pointer?: string;
  /** Route minimum in atomic units of the asset sent, on amount_too_low when the provider states it. */
  min_amount?: string;
  /** Atomic units the account can spend now, on insufficient_balance. */
  available_amount?: string;
  /** Atomic units of the asset received: the fresh quote's guaranteed output, on below_min_amount_out. */
  quoted_min_amount_out?: string;
  /** Atomic units of the asset sent: the fresh quote's input, on above_max_amount_in. */
  quoted_amount_in?: string;
};

const layers: readonly string[] = [
  "request",
  "auth",
  "grant",
  "policy",
  "budget",
  "balance",
  "provider",
  "api",
] satisfies ApiErrorLayer[];

const usdPattern = /^\d{1,12}(\.\d{1,18})?$/;
const atomicPattern = /^[0-9]{1,78}$/;
const atomicFields = [
  "min_amount",
  "available_amount",
  "quoted_min_amount_out",
  "quoted_amount_in",
] as const;

/**
 * The pointers the API names on owner, signer and policy-delegate mismatches. Only these shapes
 * are forwarded: a pointer is a field name, never a value, but an unexpected one could still carry
 * request text.
 */
const pointerPattern =
  /^\/signed_data\/(credential\/id|payload\/message\/(tenant_id|agent_id|network|recipient|account_id|owner)|signed_delegate\/(sender_id|receiver_id|actions|actions\/\d{1,3}\/(receiver_id|method_name|deposit|gas|args)))$/;

/** Keeps the allowlisted fields that are well-formed; anything else is dropped. */
export function errorDetails(input: unknown): ErrorDetails {
  if (typeof input !== "object" || input === null) return {};
  const source = input as Record<string, unknown>;
  const details: ErrorDetails = {};
  const layer = source.layer;
  if (typeof layer === "string" && layers.includes(layer)) details.layer = layer as ApiErrorLayer;
  if (source.retryable === true) details.retryable = true;
  const availableAt = source.available_at;
  if (
    typeof availableAt === "string" &&
    availableAt.length <= 40 &&
    !Number.isNaN(Date.parse(availableAt))
  )
    details.available_at = availableAt;
  const remaining = source.budget_remaining_usd;
  if (typeof remaining === "string" && usdPattern.test(remaining))
    details.budget_remaining_usd = remaining;
  const pointer = source.pointer;
  if (typeof pointer === "string" && pointerPattern.test(pointer)) details.pointer = pointer;
  for (const field of atomicFields) {
    const value = source[field];
    if (typeof value === "string" && atomicPattern.test(value)) details[field] = value;
  }
  return details;
}

/**
 * The facts an Agent API refusal carries: the layer that refused, whether the same key can retry,
 * its retry time, the field its first error names, the route minimum on amount_too_low, the
 * spendable balance on insufficient_balance and the fresh quote's figure on below_min_amount_out
 * and above_max_amount_in.
 */
export function agentApiErrorDetails(error: AgentApiError): ErrorDetails {
  const meta = error.errors[0]?.meta;
  return errorDetails({
    layer: error.layer,
    retryable: error.retryable,
    available_at: error.availableAt,
    pointer: error.errors[0]?.source?.pointer,
    min_amount: error.minAmount,
    available_amount: error.availableAmount,
    quoted_min_amount_out: meta?.quoted_min_amount_out,
    quoted_amount_in: meta?.quoted_amount_in,
  });
}
