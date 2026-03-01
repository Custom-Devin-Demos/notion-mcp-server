import { describe, it, expect } from 'vitest'
import { renderAuthTemplate } from '../template'
import type { AuthTemplate, TemplateContext } from '../types'

describe('renderAuthTemplate', () => {
  it('should render URL with template variables', () => {
    const template: AuthTemplate = {
      url: 'https://api.example.com/{{args.version}}/auth',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    }

    const context: TemplateContext = {
      args: { version: 'v2' },
    }

    const result = renderAuthTemplate(template, context)
    expect(result.url).toBe('https://api.example.com/v2/auth')
  })

  it('should render body with template variables', () => {
    const template: AuthTemplate = {
      url: 'https://api.example.com/auth',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"client_id": "{{args.clientId}}", "secret": "{{args.secret}}"}',
    }

    const context: TemplateContext = {
      args: { clientId: 'my-client', secret: 'my-secret' },
    }

    const result = renderAuthTemplate(template, context)
    expect(result.body).toBe('{"client_id": "my-client", "secret": "my-secret"}')
  })

  it('should not modify original template headers', () => {
    const template: AuthTemplate = {
      url: 'https://api.example.com/auth',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    }

    const context: TemplateContext = {
      args: {},
    }

    const result = renderAuthTemplate(template, context)
    result.headers['X-New-Header'] = 'test'

    // Original should be unmodified
    expect(template.headers['X-New-Header']).toBeUndefined()
  })

  it('should preserve template properties not related to rendering', () => {
    const template: AuthTemplate = {
      url: 'https://api.example.com/auth',
      method: 'GET',
      headers: { Authorization: 'Bearer token' },
    }

    const context: TemplateContext = {
      args: {},
    }

    const result = renderAuthTemplate(template, context)
    expect(result.method).toBe('GET')
    expect(result.headers).toEqual({ Authorization: 'Bearer token' })
  })

  it('should handle template without body', () => {
    const template: AuthTemplate = {
      url: 'https://api.example.com/{{args.path}}',
      method: 'GET',
      headers: {},
    }

    const context: TemplateContext = {
      args: { path: 'users' },
    }

    const result = renderAuthTemplate(template, context)
    expect(result.url).toBe('https://api.example.com/users')
    expect(result.body).toBeUndefined()
  })

  it('should not HTML-escape URLs', () => {
    const template: AuthTemplate = {
      url: 'https://api.example.com/auth?param={{args.value}}',
      method: 'GET',
      headers: {},
    }

    const context: TemplateContext = {
      args: { value: 'a&b<c>d' },
    }

    const result = renderAuthTemplate(template, context)
    // Mustache.escape is disabled so special chars should pass through
    expect(result.url).toBe('https://api.example.com/auth?param=a&b<c>d')
  })

  it('should handle securityScheme and servers in context', () => {
    const template: AuthTemplate = {
      url: '{{args.baseUrl}}/oauth/token',
      method: 'POST',
      headers: {},
      body: '{"token_url": "{{args.tokenUrl}}"}',
    }

    const context: TemplateContext = {
      securityScheme: {
        oauth2: {
          tokenUrl: 'https://auth.example.com/token',
        },
      },
      servers: [{ url: 'https://api.example.com', description: 'Production' }],
      args: {
        baseUrl: 'https://api.example.com',
        tokenUrl: 'https://auth.example.com/token',
      },
    }

    const result = renderAuthTemplate(template, context)
    expect(result.url).toBe('https://api.example.com/oauth/token')
    expect(result.body).toBe('{"token_url": "https://auth.example.com/token"}')
  })
})
