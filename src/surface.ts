import { MCP_AIR_SIGNUP_FORM_URI } from './config.js'

/** MCP tool surface — local stdio vs remote Streamable HTTP. */
export type McpAirSurface = 'local' | 'remote'

/**
 * Tools a caller with no AIR account may invoke. Feedback is public because the
 * most valuable feedback we can get is "your signup failed" — which, by
 * definition, arrives from someone who has no credential.
 */
export const MCP_AIR_PUBLIC_TOOL_NAMES = [
  'air_submit_feedback',
  'air_create_account',
  // App-only and public are different axes. `visibility: ['app']` hides these
  // from the model; the transport must still let them through with no token,
  // because the form calling back has no account yet. Leave them out and the
  // form renders and every submit answers 401.
  'air_signup_send_code',
  'air_signup_verify_code',
] as const satisfies ReadonlyArray<string>

/**
 * JSON-RPC methods that never need a token: the handshake itself, and listing
 * what is on offer. A client must be able to connect and see the tools before
 * it can be asked to authenticate for one of them.
 *
 * Client notifications are handled by {@link isNotification} rather than listed
 * here, so a new one does not have to be remembered.
 */
const PUBLIC_JSON_RPC_METHODS = new Set([
  'initialize',
  'ping',
  'tools/list',
  'prompts/list',
  'resources/list',
  'resources/templates/list',
])

const PUBLIC_TOOL_NAME_SET = new Set<string>(MCP_AIR_PUBLIC_TOOL_NAMES)

type JsonRpcLike = {
  readonly method?: unknown
  readonly id?: unknown
  readonly result?: unknown
  readonly error?: unknown
  readonly params?: { readonly name?: unknown; readonly uri?: unknown } | undefined
}

/**
 * A client notification: a `notifications/*` method and no `id`.
 *
 * It expects no reply, so answering 401 is wrong on its own terms — and that
 * challenge is exactly what tells a host to show its Connect card, so a client
 * that merely changed its workspace roots would be asked to sign in.
 *
 * None of them reach anything protected: `cancelled` stops a request that was
 * already gated, `progress` is informational, `roots/list_changed` only invites
 * this server to re-read roots from the client, and `initialized` finishes the
 * handshake. The spec makes `roots/list_changed` mandatory for any client that
 * declares the capability, so it is traffic we will certainly be sent.
 *
 * The missing `id` matters: it is what separates a notification from a request
 * wearing a notification's name.
 */
const isNotification = (message: JsonRpcLike, method: string): boolean =>
  method.startsWith('notifications/') && message.id === undefined

/**
 * A JSON-RPC response: an `id`, one of `result` or `error`, and no method.
 *
 * It carries no authority of its own — it can only complete a request this server
 * already sent on this session — so the gate that admitted the request governs it.
 * It must pass without a token or elicitation is unreachable before sign-in: the
 * server asks for the person's details through `elicitation/create`, and the client
 * replies with exactly this frame. Refuse it and the dialog opens, the person fills
 * it in, and their answer is rejected.
 *
 * Deliberately strict: anything else with no method is still treated as protected.
 */
const isJsonRpcResponse = (message: JsonRpcLike): boolean =>
  message.method === undefined &&
  message.id !== undefined &&
  message.id !== null &&
  (message.result !== undefined || message.error !== undefined)

const messageNeedsAuth = (message: JsonRpcLike): boolean => {
  const method = typeof message.method === 'string' ? message.method : undefined
  if (method === undefined) {
    // An unparseable frame carries no method to reason about; treat it as
    // protected rather than guessing it is safe.
    return !isJsonRpcResponse(message)
  }

  if (PUBLIC_JSON_RPC_METHODS.has(method) || isNotification(message, method)) {
    return false
  }

  if (method === 'tools/call') {
    const name = message.params?.name
    return typeof name !== 'string' || !PUBLIC_TOOL_NAME_SET.has(name)
  }

  // Gated by URI, exactly as `tools/call` is gated by name. Only the signup form
  // is public: it is static HTML holding no account data, and a caller with no
  // token has to fetch it to render the form that creates the account — the tool
  // result carries the address, never the markup. Every `air://` resource stays
  // protected, so an unauthenticated read still answers 401 and still produces
  // the client's Connect card.
  if (method === 'resources/read') {
    return message.params?.uri !== MCP_AIR_SIGNUP_FORM_URI
  }

  return true
}

/**
 * Decide, from the parsed JSON-RPC body alone, whether this request may proceed
 * without a token. The check must happen before the MCP SDK sees the request:
 * a tool handler's return value is always wrapped in a 200, and a 200 with
 * `isError` shows the user text instead of a Connect card.
 *
 * A body with no method (an HTTP GET stream or DELETE teardown) needs no token
 * of its own — the session it belongs to was already gated when it was created.
 */
export const requestNeedsAuthentication = (body: unknown): boolean => {
  if (Array.isArray(body)) {
    return body.some((message) => messageNeedsAuth(message as JsonRpcLike))
  }

  if (typeof body !== 'object' || body === null) {
    return false
  }

  return messageNeedsAuth(body as JsonRpcLike)
}

export const MCP_AIR_REMOTE_TOOL_COUNT = 44 as const

/**
 * Remote surface. Drops the two tools hosted Claude clients cannot drive:
 * - `air_run_assessment_from_file` (no local filesystem)
 * - `air_run_full_assessment_pipeline` (MCP Tasks is a draft extension hosted clients reject)
 */
export const MCP_AIR_REMOTE_TOOL_NAMES = [
  'air_list_domains',
  'air_get_domain',
  'air_list_projects',
  'air_get_project',
  'air_create_project',
  'air_list_industries',
  'air_set_domain_industries',
  'air_search',
  'air_list_documents',
  'air_get_document_download_url',
  'air_list_artifacts',
  'air_get_artifact_text',
  'air_upload_document_init',
  'air_upload_document_complete',
  'air_upload_document',
  'air_list_assessments',
  'air_get_assessment',
  'air_get_assessment_report',
  'air_get_assessment_summary',
  'air_list_open_facts',
  'air_ask_open_facts',
  'air_submit_fact_answers',
  'air_list_project_fact_answers',
  'air_save_prepared_answers',
  'air_get_rules_notice',
  'air_ask_screening_questions',
  'air_postpone_rules_notice',
  'air_recheck_tier',
  'air_list_project_decisions',
  'air_record_project_decision',
  'air_get_assessment_stages',
  'air_get_assessment_input_artifacts',
  'air_create_assessment_draft',
  'air_start_assessment',
  'air_retry_assessment',
  'air_get_domain_portfolio',
  'air_wait_for_document_extraction',
  'air_wait_for_assessment',
  'air_submit_feedback',
  'air_request_credits',
  'air_get_credit_balance',
  'air_create_account',
  'air_signup_send_code',
  'air_signup_verify_code',
] as const satisfies ReadonlyArray<string>
