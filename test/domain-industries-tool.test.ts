import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { describe, expect, it, vi } from 'vitest'

import type { IntegratorApiClient } from '../src/client/integrator-api.js'
import { createAirMcpServer } from '../src/server.js'

const stubApi = () => ({
  resolveApiKey: () => 'air_key',
  listIndustries: vi.fn().mockResolvedValue([
    { nodeId: 'IND.FIN', parentNodeId: null, level: 1, name: 'Financial Services', description: 'long' },
  ]),
  listDomainIndustries: vi.fn().mockResolvedValue([{ nodeId: 'IND.FIN.CREDIT' }]),
  setDomainIndustries: vi.fn().mockResolvedValue([{ nodeId: 'IND.FIN.CREDIT' }, { nodeId: 'XFN.CX' }]),
})

const call = async (api: ReturnType<typeof stubApi>, name: string, args: Record<string, unknown>) => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  const server = createAirMcpServer(
    { apiUrl: 'http://localhost:4001', apiKey: 'air_key' },
    { api: api as unknown as IntegratorApiClient },
  )
  const client = new Client({ name: 'domain-industries-test', version: '1.0.0' })
  await server.connect(serverTransport)
  await client.connect(clientTransport)
  const result = await client.callTool({ name, arguments: args })
  const text = (result.content as ReadonlyArray<{ text?: string }>).map((part) => part.text ?? '').join('')
  return { isError: result.isError === true, body: JSON.parse(text) as unknown }
}

describe('air_set_domain_industries', () => {
  it('reads the industries when nodeIds is omitted, and never writes', async () => {
    const api = stubApi()
    const { body } = await call(api, 'air_set_domain_industries', { domainPid: 'dom_1' })

    expect(api.listDomainIndustries).toHaveBeenCalledTimes(1)
    expect(api.listDomainIndustries).toHaveBeenCalledWith('dom_1')
    expect(api.setDomainIndustries).not.toHaveBeenCalled()
    expect(body).toEqual([{ nodeId: 'IND.FIN.CREDIT' }])
  })

  it('replaces the industries with exactly the given ids, including an empty list', async () => {
    const api = stubApi()
    await call(api, 'air_set_domain_industries', {
      domainPid: 'dom_1',
      nodeIds: ['IND.FIN.CREDIT', 'XFN.CX'],
    })
    await call(api, 'air_set_domain_industries', { domainPid: 'dom_1', nodeIds: [] })

    expect(api.setDomainIndustries.mock.calls).toEqual([
      ['dom_1', ['IND.FIN.CREDIT', 'XFN.CX']],
      ['dom_1', []],
    ])
    expect(api.listDomainIndustries).not.toHaveBeenCalled()
  })

  it('rejects more than five industries before calling the API', async () => {
    const api = stubApi()
    const { isError } = await call(api, 'air_set_domain_industries', {
      domainPid: 'dom_1',
      nodeIds: ['A', 'B', 'C', 'D', 'E', 'F'],
    }).catch(() => ({ isError: true, body: null }))

    expect(isError).toBe(true)
    expect(api.setDomainIndustries).not.toHaveBeenCalled()
  })
})

describe('air_list_industries', () => {
  it('returns each node without its long description', async () => {
    const api = stubApi()
    const { body } = await call(api, 'air_list_industries', {})

    expect(body).toEqual([
      { nodeId: 'IND.FIN', parentNodeId: null, level: 1, name: 'Financial Services' },
    ])
  })
})
