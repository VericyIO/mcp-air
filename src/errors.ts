import {
  MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_READ,
  MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_WRITE,
  MCP_INTEGRATOR_API_KEY_SCOPE_DOMAINS_READ,
  MCP_INTEGRATOR_API_KEY_SCOPE_DOMAINS_WRITE,
  MCP_INTEGRATOR_API_KEY_SCOPE_PORTFOLIO_READ,
  MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_READ,
  MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_WRITE,
  MCP_INTEGRATOR_API_KEY_SCOPE_SEARCH_READ,
} from './constants.js'

export class IntegratorApiError extends Error {
  readonly status: number
  readonly body: string

  constructor(status: number, body: string) {
    super(formatIntegratorApiError(status, body))
    this.name = 'IntegratorApiError'
    this.status = status
    this.body = body
  }
}

/**
 * The API's own next step for a 402. It knows whether the org can buy credits
 * and what the trial state is, so its wording beats anything composed here.
 */
const recoveryFromBody = (body: string): string | undefined => {
  try {
    const parsed: unknown = JSON.parse(body)
    if (typeof parsed !== 'object' || parsed === null) {
      return undefined
    }
    const recovery = (parsed as { readonly recovery?: unknown }).recovery
    return typeof recovery === 'string' && recovery.trim().length > 0
      ? recovery.trim()
      : undefined
  } catch {
    return undefined
  }
}

/**
 * The API is precise in seconds; a person needs language. `retryAfter: 85178`
 * rendered literally tells a user nothing they can act on.
 */
export const humanRetryAfter = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return 'shortly'
  }
  if (seconds < 60) {
    return 'in under a minute'
  }
  if (seconds < 3_600) {
    const minutes = Math.round(seconds / 60)
    return `in about ${String(minutes)} minute${minutes === 1 ? '' : 's'}`
  }
  if (seconds < 20 * 3_600) {
    const hours = Math.round(seconds / 3_600)
    return `in about ${String(hours)} hour${hours === 1 ? '' : 's'}`
  }
  if (seconds < 48 * 3_600) {
    return 'tomorrow'
  }
  const days = Math.round(seconds / 86_400)
  return `in about ${String(days)} days`
}

const retryAfterFromBody = (body: string): number | undefined => {
  try {
    const parsed: unknown = JSON.parse(body)
    if (typeof parsed !== 'object' || parsed === null) {
      return undefined
    }
    const retryAfter = (parsed as { readonly retryAfter?: unknown }).retryAfter
    return typeof retryAfter === 'number' ? retryAfter : undefined
  } catch {
    return undefined
  }
}

export const formatIntegratorApiError = (status: number, body: string): string => {
  const trimmed = body.trim()
  const detail = trimmed.length > 0 ? trimmed : '(empty response body)'

  if (status === 402) {
    const recovery = recoveryFromBody(body)
    return recovery === undefined
      ? `AIR API billing error (402). Insufficient credits or inactive billing. Response: ${detail}`
      : `AIR API billing error (402). ${recovery} Use air_request_credits to ask Thalus, or air_get_credit_balance for the balance and the purchaseUrl link to buy credits.`
  }

  if (status === 429) {
    const retryAfter = retryAfterFromBody(body)
    return retryAfter === undefined
      ? 'AIR API rate limit reached (429). Try again shortly.'
      : `AIR API rate limit reached (429). Try again ${humanRetryAfter(retryAfter)}.`
  }

  switch (status) {
    case 401:
      return `AIR API authentication failed (401). Verify ${'AIR_API_KEY'} is valid and not revoked. See https://air.thalus.ai/docs/guides/getting-started`
    case 403:
      return `AIR API forbidden (403). Your API key may lack the required scope for this operation. Use assessmentRunner for AIR Scan-only flows or fullPipeline for uploads, search, and portfolio. Response: ${detail}`
    case 404:
      return `AIR API not found (404). Check domainPid, projectPid, or assessmentPid. Response: ${detail}`
    case 409:
      return `AIR API conflict (409). The resource is in a state that rejects this action. Response: ${detail}`
    case 503:
      return `AIR API unavailable (503). Retry shortly. Response: ${detail}`
    default:
      return `AIR API request failed (${status}). Response: ${detail}`
  }
}

const scopeHints: Readonly<Record<string, string>> = {
  air_list_domains: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_DOMAINS_READ}`,
  air_get_domain: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_DOMAINS_READ}`,
  air_list_projects: `Requires scopes: ${MCP_INTEGRATOR_API_KEY_SCOPE_DOMAINS_READ}, ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_READ}`,
  air_get_project: `Requires scopes: ${MCP_INTEGRATOR_API_KEY_SCOPE_DOMAINS_READ}, ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_READ}`,
  air_create_project: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_DOMAINS_WRITE} (fullPipeline preset)`,
  air_list_industries: 'Requires a signed-in AIR account or API key',
  air_set_domain_industries: `Reading requires ${MCP_INTEGRATOR_API_KEY_SCOPE_DOMAINS_READ}; setting requires ${MCP_INTEGRATOR_API_KEY_SCOPE_DOMAINS_WRITE} (fullPipeline preset)`,
  air_search: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_SEARCH_READ} (fullPipeline preset)`,
  air_list_documents: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_READ}`,
  air_get_document_download_url: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_READ}`,
  air_list_artifacts: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_READ}`,
  air_get_artifact_text: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_READ}`,
  air_upload_document_init: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_WRITE} (fullPipeline preset)`,
  air_upload_document_complete: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_WRITE} (fullPipeline preset)`,
  air_upload_document: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_WRITE} (fullPipeline preset)`,
  air_list_assessments: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_READ}`,
  air_get_assessment: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_READ}`,
  air_get_assessment_report: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_READ}`,
  air_get_assessment_summary: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_READ}`,
  air_list_open_facts: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_READ}`,
  air_ask_open_facts: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_WRITE}`,
  air_submit_fact_answers: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_WRITE}`,
  air_list_project_fact_answers: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_READ}`,
  air_save_prepared_answers: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_WRITE}`,
  air_get_rules_notice: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_READ}`,
  air_ask_screening_questions: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_READ}`,
  air_postpone_rules_notice: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_WRITE} (fullPipeline preset)`,
  air_recheck_tier: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_WRITE}`,
  air_list_project_decisions: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_READ}`,
  air_record_project_decision: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_WRITE} (fullPipeline preset)`,
  air_get_assessment_stages: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_READ}`,
  air_get_assessment_input_artifacts: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_READ}`,
  air_create_assessment_draft: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_WRITE}`,
  air_start_assessment: `Requires scopes: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_WRITE}, ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_READ} (consumes org credits)`,
  air_retry_assessment: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_WRITE} (consumes org credits)`,
  air_get_domain_portfolio: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PORTFOLIO_READ} (fullPipeline preset); domain API keys only for their bound domain`,
  air_wait_for_document_extraction: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_READ}`,
  air_wait_for_assessment: `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_READ}`,
  air_run_assessment_from_file: `Requires scopes: ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_WRITE}, ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_WRITE} (fullPipeline preset)`,
  air_run_full_assessment_pipeline: `Requires scopes: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_WRITE}, ${MCP_INTEGRATOR_API_KEY_SCOPE_PROJECTS_READ}`,
  air_submit_feedback: 'Requires no scope. Works with no account at all when you supply a contact email',
  air_request_credits:
    'Requires no scope beyond a valid credential. The reply goes to the organization owner',
  air_get_credit_balance: 'Requires no scope beyond a valid credential',
  'resource:assessment-report': `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_READ}`,
  'resource:assessment-stages': `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_READ}`,
  'resource:project-assessments': `Requires scope: ${MCP_INTEGRATOR_API_KEY_SCOPE_ASSESSMENTS_READ}`,
}

export const scopeHintForTool = (toolName: string): string =>
  scopeHints[toolName] ??
  'See https://air.thalus.ai/docs/guides/authentication for scope presets'

export const formatHandlerError = (error: unknown, handlerName: string): string => {
  const hint = scopeHintForTool(handlerName)
  if (error instanceof IntegratorApiError) {
    return `${error.message}\n\nHint: ${hint}`
  }
  if (error instanceof Error) {
    return `${error.message}\n\nHint: ${hint}`
  }
  return `Unknown error: ${String(error)}\n\nHint: ${hint}`
}

/**
 * A failed tool shows only in the person's chat, so without this line nobody at
 * Thalus can see it. Status and message only: never the request arguments.
 */
const logToolError = (error: unknown, toolName: string): void => {
  const detail =
    error instanceof IntegratorApiError
      ? `API ${error.status}`
      : error instanceof Error
        ? error.message
        : String(error)
  process.stderr.write(`[mcp-air] tool ${toolName} failed: ${detail}\n`)
}

export const toolErrorResult = (error: unknown, toolName: string) => {
  logToolError(error, toolName)
  return {
    isError: true as const,
    content: [{ type: 'text' as const, text: formatHandlerError(error, toolName) }],
  }
}

export const toolJsonResult = (data: unknown) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
})

/**
 * Serialize a payload only if it fits the client's tool-result budget.
 * Oversized payloads are refused with instructions rather than silently truncated
 * by the client, which would hand the model a broken JSON fragment.
 */
export const toolJsonResultWithinBudget = (
  data: unknown,
  maxChars: number,
  oversizeHint: (actualChars: number) => string,
) => {
  const text = JSON.stringify(data, null, 2)
  if (text.length > maxChars) {
    return {
      isError: true as const,
      content: [{ type: 'text' as const, text: oversizeHint(text.length) }],
    }
  }
  return { content: [{ type: 'text' as const, text }] }
}

export const runResourceHandler = async <T>(
  resourceName: string,
  handler: () => Promise<T>,
): Promise<T> => {
  try {
    return await handler()
  } catch (error) {
    throw new Error(formatHandlerError(error, resourceName))
  }
}
