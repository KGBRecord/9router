import { saveRequestUsage, saveRequestDetail } from "@/lib/usageDb.js";
import { buildRequestDetail } from "open-sse/handlers/chatCore/requestDetail.js";

/**
 * Record one System One upstream call in usage history + request details (fail-open).
 * Shared by the /v1/systemone HTTP handler and the combo smart-router so both show up
 * in Usage and Request Logs.
 *
 * @param {object} p
 * @param {string} p.provider
 * @param {string} p.model
 * @param {string} [p.connectionId]
 * @param {string} [p.apiKey]
 * @param {string} p.endpoint - Label shown in Usage (path, or "combo:smart-router")
 * @param {object} p.body - System One request body ({ state, questions })
 * @param {object|null} [p.usage] - { prompt_tokens, completion_tokens }
 * @param {object|null} [p.answers] - Parsed answers from the response (success only)
 * @param {number} p.startedAt - Date.now() when the call started
 * @param {number} [p.statusCode=200]
 * @param {string} [p.error]
 */
export function recordSystemoneCall({
  provider, model, connectionId, apiKey, endpoint, body,
  usage = null, answers = null, startedAt, statusCode = 200, error,
}) {
  try {
    const ok = statusCode >= 200 && statusCode < 300;
    const tokens = {
      prompt_tokens: usage?.prompt_tokens || 0,
      completion_tokens: usage?.completion_tokens || 0,
    };
    tokens.total_tokens = tokens.prompt_tokens + tokens.completion_tokens;

    if (ok && usage) {
      saveRequestUsage({ provider, model, connectionId, apiKey, endpoint, tokens, status: "success" }).catch(() => {});
    }

    const questions = body?.questions && typeof body.questions === "object" ? Object.keys(body.questions) : [];
    saveRequestDetail(buildRequestDetail({
      provider, model, connectionId,
      latency: { ttft: 0, total: Date.now() - startedAt },
      tokens,
      request: {
        endpoint,
        kind: "systemone",
        questions,
        state: typeof body?.state === "string" ? body.state.slice(0, 2000) : body?.state,
      },
      response: ok ? { content: JSON.stringify(answers ?? {}), status: statusCode, thinking: null } : { error, status: statusCode, thinking: null },
      status: ok ? "success" : "error",
      statusCode,
      ...(ok ? {} : { error }),
    })).catch(() => {});
  } catch {
    // never break the request path
  }
}
