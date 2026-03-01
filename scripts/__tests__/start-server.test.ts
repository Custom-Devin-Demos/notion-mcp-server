import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Mock dependencies before importing the module under test
const mockConnect = vi.fn()
const mockGetServer = vi.fn().mockReturnValue({ close: vi.fn() })

vi.mock('../../src/init-server', () => ({
  initProxy: vi.fn().mockResolvedValue({
    connect: mockConnect,
    getServer: mockGetServer,
  }),
  ValidationError: class ValidationError extends Error {
    errors: any[]
    constructor(errors: any[]) {
      super('OpenAPI validation failed')
      this.name = 'ValidationError'
      this.errors = errors
    }
  },
}))

vi.mock('@modelcontextprotocol/sdk/server/stdio.js', () => ({
  StdioServerTransport: vi.fn().mockImplementation(function (this: any) {
    this.type = 'stdio'
  }),
}))

const mockHandleRequest = vi.fn()
vi.mock('@modelcontextprotocol/sdk/server/streamableHttp.js', () => ({
  StreamableHTTPServerTransport: vi.fn().mockImplementation(function (this: any) {
    this.handleRequest = mockHandleRequest
    this.sessionId = 'test-session'
    this.onclose = null
  }),
}))

vi.mock('@modelcontextprotocol/sdk/types.js', () => ({
  isInitializeRequest: vi.fn().mockReturnValue(false),
}))

// Capture registered route handlers from express
const routeHandlers: Record<string, Record<string, Function>> = {}
const middlewareHandlers: Record<string, Function[]> = {}

vi.mock('express', () => {
  const mockApp = {
    use: vi.fn().mockImplementation((pathOrMiddleware: any, handler?: any) => {
      if (typeof pathOrMiddleware === 'string' && handler) {
        if (!middlewareHandlers[pathOrMiddleware]) middlewareHandlers[pathOrMiddleware] = []
        middlewareHandlers[pathOrMiddleware].push(handler)
      }
    }),
    get: vi.fn().mockImplementation((path: string, handler: Function) => {
      if (!routeHandlers[path]) routeHandlers[path] = {}
      routeHandlers[path]['get'] = handler
    }),
    post: vi.fn().mockImplementation((path: string, handler: Function) => {
      if (!routeHandlers[path]) routeHandlers[path] = {}
      routeHandlers[path]['post'] = handler
    }),
    delete: vi.fn().mockImplementation((path: string, handler: Function) => {
      if (!routeHandlers[path]) routeHandlers[path] = {}
      routeHandlers[path]['delete'] = handler
    }),
    listen: vi.fn().mockImplementation((_port: number, _host: string, cb: () => void) => {
      cb()
    }),
  }
  const express = vi.fn().mockReturnValue(mockApp)
  ;(express as any).json = vi.fn().mockReturnValue(vi.fn())
  return { default: express }
})

describe('startServer', () => {
  const originalArgv = process.argv
  const originalExit = process.exit

  beforeEach(() => {
    vi.clearAllMocks()
    // Use a mock that throws only when explicitly expected in tests
    // The top-level startServer() call in start-server.ts will invoke process.exit
    // on import; we need it to not throw to avoid unhandled rejections
    process.exit = vi.fn() as any
  })

  afterEach(() => {
    process.argv = originalArgv
    process.exit = originalExit
    vi.resetModules()
  })

  describe('stdio transport', () => {
    it('should start with stdio transport by default', async () => {
      process.argv = ['node', 'start-server.ts']

      const { startServer } = await import('../start-server')
      const result = await startServer(process.argv)

      const { initProxy } = await import('../../src/init-server')
      expect(initProxy).toHaveBeenCalled()
      expect(mockConnect).toHaveBeenCalled()
    })

    it('should start with explicit stdio transport', async () => {
      process.argv = ['node', 'start-server.ts', '--transport', 'stdio']

      const { startServer } = await import('../start-server')
      const result = await startServer(process.argv)

      expect(mockConnect).toHaveBeenCalled()
    })
  })

  describe('http transport', () => {
    it('should start with http transport', async () => {
      process.argv = ['node', 'start-server.ts', '--transport', 'http']

      const { startServer } = await import('../start-server')
      const result = await startServer(process.argv)

      // HTTP transport returns a dummy server object
      expect(result).toBeDefined()
      expect(result).toHaveProperty('close')
    })

    it('should use custom port', async () => {
      process.argv = ['node', 'start-server.ts', '--transport', 'http', '--port', '8080']

      const { startServer } = await import('../start-server')
      const result = await startServer(process.argv)

      expect(result).toBeDefined()
    })
  })

  describe('unsupported transport', () => {
    it('should throw for unsupported transport type', async () => {
      process.argv = ['node', 'start-server.ts', '--transport', 'websocket']

      const { startServer } = await import('../start-server')
      await expect(startServer(process.argv)).rejects.toThrow(
        "Unsupported transport: websocket. Use 'stdio' or 'http'.",
      )
    })
  })

  describe('help flag', () => {
    it('should call process.exit(0) when --help flag is provided', async () => {
      process.argv = ['node', 'start-server.ts', '--help']

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      const { startServer } = await import('../start-server')
      await startServer(process.argv)

      expect(process.exit).toHaveBeenCalledWith(0)
      expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('Usage:'))
      consoleSpy.mockRestore()
    })

    it('should call process.exit(0) when -h flag is provided', async () => {
      process.argv = ['node', 'start-server.ts', '-h']

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      const { startServer } = await import('../start-server')
      await startServer(process.argv)

      expect(process.exit).toHaveBeenCalledWith(0)
      consoleSpy.mockRestore()
    })
  })

  describe('auth options', () => {
    it('should start http with --auth-token', async () => {
      process.argv = ['node', 'start-server.ts', '--transport', 'http', '--auth-token', 'mytoken123']

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      const { startServer } = await import('../start-server')
      const result = await startServer(process.argv)

      expect(result).toBeDefined()
      expect(result).toHaveProperty('close')
      consoleSpy.mockRestore()
    })

    it('should start http with --disable-auth', async () => {
      process.argv = ['node', 'start-server.ts', '--transport', 'http', '--disable-auth']

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      const { startServer } = await import('../start-server')
      const result = await startServer(process.argv)

      expect(result).toBeDefined()
      // With disable-auth, the "Authentication: Disabled" message should be logged
      expect(consoleSpy).toHaveBeenCalledWith('Authentication: Disabled')
      consoleSpy.mockRestore()
    })

    it('should use AUTH_TOKEN env var for http transport', async () => {
      process.argv = ['node', 'start-server.ts', '--transport', 'http']
      process.env.AUTH_TOKEN = 'env-token-value'

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      const { startServer } = await import('../start-server')
      const result = await startServer(process.argv)

      expect(result).toBeDefined()
      delete process.env.AUTH_TOKEN
      consoleSpy.mockRestore()
    })
  })

  describe('HTTP route handlers', () => {
    async function setupHttpServer() {
      process.argv = ['node', 'start-server.ts', '--transport', 'http']
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      // Clear captured handlers
      for (const key of Object.keys(routeHandlers)) delete routeHandlers[key]
      for (const key of Object.keys(middlewareHandlers)) delete middlewareHandlers[key]
      const { startServer } = await import('../start-server')
      await startServer(process.argv)
      consoleSpy.mockRestore()
      return { routeHandlers, middlewareHandlers }
    }

    it('should register health endpoint that returns status', async () => {
      await setupHttpServer()

      const healthHandler = routeHandlers['/health']?.['get']
      expect(healthHandler).toBeDefined()

      const mockRes = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      }
      healthHandler({} as any, mockRes as any)
      expect(mockRes.status).toHaveBeenCalledWith(200)
      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
        status: 'healthy',
        transport: 'http',
      }))
    })

    it('should handle POST /mcp with invalid request (no session, not init)', async () => {
      await setupHttpServer()

      const postHandler = routeHandlers['/mcp']?.['post']
      expect(postHandler).toBeDefined()

      const mockReq = {
        headers: {},
        body: { method: 'tools/list' },
      }
      const mockRes = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        headersSent: false,
      }

      await postHandler(mockReq, mockRes)
      expect(mockRes.status).toHaveBeenCalledWith(400)
      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
        error: expect.objectContaining({
          code: -32000,
          message: 'Bad Request: No valid session ID provided',
        }),
      }))
    })

    it('should handle POST /mcp error and return 500', async () => {
      await setupHttpServer()

      const postHandler = routeHandlers['/mcp']?.['post']
      expect(postHandler).toBeDefined()

      // Mock isInitializeRequest to return true for this test
      const { isInitializeRequest } = await import('@modelcontextprotocol/sdk/types.js')
      ;(isInitializeRequest as any).mockReturnValueOnce(true)

      // Make connect throw
      mockConnect.mockRejectedValueOnce(new Error('Connection failed'))

      const mockReq = {
        headers: {},
        body: { method: 'initialize' },
      }
      const mockRes = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        headersSent: false,
      }
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      await postHandler(mockReq, mockRes)
      expect(mockRes.status).toHaveBeenCalledWith(500)
      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
        error: expect.objectContaining({
          code: -32603,
        }),
      }))
      errorSpy.mockRestore()
    })

    it('should handle GET /mcp with missing session ID', async () => {
      await setupHttpServer()

      const getHandler = routeHandlers['/mcp']?.['get']
      expect(getHandler).toBeDefined()

      const mockReq = { headers: {} }
      const mockRes = {
        status: vi.fn().mockReturnThis(),
        send: vi.fn(),
      }

      await getHandler(mockReq, mockRes)
      expect(mockRes.status).toHaveBeenCalledWith(400)
      expect(mockRes.send).toHaveBeenCalledWith('Invalid or missing session ID')
    })

    it('should handle DELETE /mcp with missing session ID', async () => {
      await setupHttpServer()

      const deleteHandler = routeHandlers['/mcp']?.['delete']
      expect(deleteHandler).toBeDefined()

      const mockReq = { headers: {} }
      const mockRes = {
        status: vi.fn().mockReturnThis(),
        send: vi.fn(),
      }

      await deleteHandler(mockReq, mockRes)
      expect(mockRes.status).toHaveBeenCalledWith(400)
      expect(mockRes.send).toHaveBeenCalledWith('Invalid or missing session ID')
    })

    it('should register auth middleware when auth is enabled', async () => {
      await setupHttpServer()

      // Auth middleware should be registered on /mcp
      expect(middlewareHandlers['/mcp']).toBeDefined()
      expect(middlewareHandlers['/mcp'].length).toBeGreaterThan(0)

      const authMiddleware = middlewareHandlers['/mcp'][0]

      // Test missing token
      const mockReqNoToken = { headers: {} }
      const mockRes = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      }
      authMiddleware(mockReqNoToken as any, mockRes as any, vi.fn())
      expect(mockRes.status).toHaveBeenCalledWith(401)

      // Test invalid token
      const mockReqBadToken = { headers: { authorization: 'Bearer wrong-token' } }
      const mockRes2 = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      }
      authMiddleware(mockReqBadToken as any, mockRes2 as any, vi.fn())
      expect(mockRes2.status).toHaveBeenCalledWith(403)
    })

    it('should call next() when auth middleware receives valid token', async () => {
      // Use a known token via --auth-token flag
      process.argv = ['node', 'start-server.ts', '--transport', 'http', '--auth-token', 'valid-test-token']
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      for (const key of Object.keys(routeHandlers)) delete routeHandlers[key]
      for (const key of Object.keys(middlewareHandlers)) delete middlewareHandlers[key]
      const { startServer } = await import('../start-server')
      await startServer(process.argv)
      consoleSpy.mockRestore()

      expect(middlewareHandlers['/mcp']).toBeDefined()
      const authMiddleware = middlewareHandlers['/mcp'][0]

      const mockReqValidToken = { headers: { authorization: 'Bearer valid-test-token' } }
      const mockRes = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      }
      const mockNext = vi.fn()
      authMiddleware(mockReqValidToken as any, mockRes as any, mockNext)
      expect(mockNext).toHaveBeenCalled()
      expect(mockRes.status).not.toHaveBeenCalled()
    })

    it('should handle POST /mcp with init request and create transport', async () => {
      await setupHttpServer()

      const postHandler = routeHandlers['/mcp']?.['post']
      expect(postHandler).toBeDefined()

      // Mock isInitializeRequest to return true
      const { isInitializeRequest } = await import('@modelcontextprotocol/sdk/types.js')
      ;(isInitializeRequest as any).mockReturnValueOnce(true)

      const mockReq = {
        headers: {},
        body: { method: 'initialize' },
      }
      const mockRes = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        headersSent: false,
      }

      await postHandler(mockReq, mockRes)

      // Should have called connect and handleRequest
      expect(mockConnect).toHaveBeenCalled()
      expect(mockHandleRequest).toHaveBeenCalled()
    })

    it('should handle POST /mcp error when headers already sent', async () => {
      await setupHttpServer()

      const postHandler = routeHandlers['/mcp']?.['post']
      expect(postHandler).toBeDefined()

      const { isInitializeRequest } = await import('@modelcontextprotocol/sdk/types.js')
      ;(isInitializeRequest as any).mockReturnValueOnce(true)

      // Make connect throw
      mockConnect.mockRejectedValueOnce(new Error('Connection failed'))

      const mockReq = {
        headers: {},
        body: { method: 'initialize' },
      }
      const mockRes = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        headersSent: true, // headers already sent
      }
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      await postHandler(mockReq, mockRes)
      // Should NOT call status since headersSent is true
      expect(mockRes.status).not.toHaveBeenCalled()
      errorSpy.mockRestore()
    })
  })

  describe('BASE_URL environment variable', () => {
    it('should use BASE_URL env var when set', async () => {
      process.argv = ['node', 'start-server.ts']
      process.env.BASE_URL = 'https://custom-api.example.com'

      const { startServer } = await import('../start-server')
      await startServer(process.argv)

      expect(mockConnect).toHaveBeenCalled()
      delete process.env.BASE_URL
    })
  })

  describe('unrecognized arguments', () => {
    it('should ignore unrecognized arguments', async () => {
      process.argv = ['node', 'start-server.ts', '--unknown-flag', 'some-value']

      const { startServer } = await import('../start-server')
      await startServer(process.argv)

      // Should still start with stdio transport (default)
      expect(mockConnect).toHaveBeenCalled()
    })
  })
})
