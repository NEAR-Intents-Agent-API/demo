"use client";

import { errorMessage, type QuoteTokens } from "@/lib/http/messages";

/**
 * Pass the error itself, not its message: its details add the USD left and the retry time. Pass
 * `tokens` for a move that sends and receives known assets, so a fresh quote's figure reads in them.
 */
export function FlowError({ error, tokens }: { error: unknown; tokens?: QuoteTokens }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive"
    >
      {errorMessage(error, tokens)}
    </p>
  );
}
