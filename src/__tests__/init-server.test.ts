import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

// Mock dependencies before importing the module under test
vi.mock('node:fs')
vi.mock('../openapi-mcp-server/mcp/proxy', () => {
  return {
    MCPProxy: vi.fn().mockImplementation(function (this: any) {
      this.connect = vi.fn()
      this.getServer = vi.fn()
    }),
  }
})

describe('init-server', () => {
  const originalCwd = process.cwd
  const originalExit = process.exit

  beforeEach(() => {
    vi.clearAllMocks()
    // Mock process.cwd
    process.cwd = vi.fn().mockReturnValue('/test')
    // Mock process.exit to throw instead of actually exiting
    process.exit = vi.fn().mockImplementation((code?: number) => {
      throw new Error(`process.exit(${code})`)
    }) as any
  })

  afterEach(() => {
    process.cwd = originalCwd
    process.exit = originalExit
    vi.resetModules()
  })

  describe('ValidationError', () => {
    it('should create a ValidationError with errors array', async () => {
      const { ValidationError } = await import('../init-server')
      const errors = [{ message: 'Invalid schema' }, { message: 'Missing field' }]
      const error = new ValidationError(errors)

      expect(error).toBeInstanceOf(Error)
      expect(error.name).toBe('ValidationError')
      expect(error.message).toBe('OpenAPI validation failed')
      expect(error.errors).toEqual(errors)
    })
  })

  describe('initProxy', () => {
    it('should load spec and create MCPProxy', async () => {
      const validSpec = JSON.stringify({
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        servers: [{ url: 'https://api.example.com' }],
        paths: {},
      })

      vi.mocked(fs.readFileSync).mockReturnValue(validSpec)

      const { initProxy } = await import('../init-server')
      const proxy = await initProxy('spec.json', undefined)

      expect(fs.readFileSync).toHaveBeenCalledWith(
        path.resolve('/test', 'spec.json'),
        'utf-8',
      )
      expect(proxy).toBeDefined()
    })

    it('should override base URL when provided', async () => {
      const validSpec = JSON.stringify({
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        servers: [{ url: 'https://api.example.com' }],
        paths: {},
      })

      vi.mocked(fs.readFileSync).mockReturnValue(validSpec)

      const { MCPProxy } = await import('../openapi-mcp-server/mcp/proxy')
      const { initProxy } = await import('../init-server')
      await initProxy('spec.json', 'https://custom-url.com')

      // MCPProxy should be called with the overridden base URL
      expect(MCPProxy).toHaveBeenCalledWith(
        'Notion API',
        expect.objectContaining({
          servers: [{ url: 'https://custom-url.com' }],
        }),
      )
    })

    it('should exit when spec file cannot be read', async () => {
      vi.mocked(fs.readFileSync).mockImplementation(() => {
        throw new Error('ENOENT: no such file or directory')
      })

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const { initProxy } = await import('../init-server')

      await expect(initProxy('nonexistent.json', undefined)).rejects.toThrow('process.exit(1)')
      expect(consoleSpy).toHaveBeenCalledWith(
        'Failed to read OpenAPI specification file:',
        expect.stringContaining('ENOENT'),
      )
      consoleSpy.mockRestore()
    })

    it('should exit when spec JSON is invalid', async () => {
      vi.mocked(fs.readFileSync).mockReturnValue('not valid json{{{')

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const { initProxy } = await import('../init-server')

      await expect(initProxy('bad.json', undefined)).rejects.toThrow('process.exit(1)')
      expect(consoleSpy).toHaveBeenCalledWith(
        'Failed to parse OpenAPI spec:',
        expect.any(String),
      )
      consoleSpy.mockRestore()
    })
  })
})
