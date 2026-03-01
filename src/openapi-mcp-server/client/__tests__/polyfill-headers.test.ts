import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Test the exported Headers (which may be native or polyfill)
describe('PolyfillHeaders - exported Headers', () => {
  it('should export a Headers class', async () => {
    const { Headers } = await import('../polyfill-headers')
    expect(Headers).toBeDefined()
    expect(typeof Headers).toBe('function')
  })

  it('should create an instance with no arguments', async () => {
    const { Headers } = await import('../polyfill-headers')
    const headers = new Headers()
    expect(headers).toBeDefined()
  })

  it('should create an instance with initial headers', async () => {
    const { Headers } = await import('../polyfill-headers')
    const headers = new Headers({ 'content-type': 'application/json' })
    expect(headers.get('content-type')).toBe('application/json')
  })

  it('should append and get headers (case-insensitive)', async () => {
    const { Headers } = await import('../polyfill-headers')
    const headers = new Headers()
    headers.append('Content-Type', 'application/json')
    expect(headers.get('content-type')).toBe('application/json')
    expect(headers.get('Content-Type')).toBe('application/json')
  })

  it('should return null for non-existent headers', async () => {
    const { Headers } = await import('../polyfill-headers')
    const headers = new Headers()
    expect(headers.get('x-missing')).toBeNull()
  })

  it('should join multiple values with comma', async () => {
    const { Headers } = await import('../polyfill-headers')
    const headers = new Headers()
    headers.append('accept', 'text/html')
    headers.append('accept', 'application/json')
    expect(headers.get('accept')).toBe('text/html, application/json')
  })

  it('should handle multiple headers in constructor', async () => {
    const { Headers } = await import('../polyfill-headers')
    const headers = new Headers({
      'content-type': 'application/json',
      'authorization': 'Bearer token123',
    })
    expect(headers.get('content-type')).toBe('application/json')
    expect(headers.get('authorization')).toBe('Bearer token123')
  })
})

// Test the PolyfillHeaders class directly by temporarily removing global.Headers
describe('PolyfillHeaders - polyfill class directly', () => {
  let savedHeaders: any

  beforeEach(() => {
    savedHeaders = (global as any).Headers
    delete (global as any).Headers
    vi.resetModules()
  })

  afterEach(() => {
    (global as any).Headers = savedHeaders
    vi.resetModules()
  })

  it('should use PolyfillHeaders when global.Headers is absent', async () => {
    const { Headers: PolyfillHeaders } = await import('../polyfill-headers')
    expect(PolyfillHeaders).toBeDefined()
    // PolyfillHeaders is different from the native Headers
    expect(PolyfillHeaders).not.toBe(savedHeaders)
  })

  it('should create instance with no arguments', async () => {
    const { Headers: PolyfillHeaders } = await import('../polyfill-headers')
    const headers = new PolyfillHeaders()
    expect(headers).toBeDefined()
  })

  it('should create instance with initial headers object', async () => {
    const { Headers: PolyfillHeaders } = await import('../polyfill-headers')
    const headers = new PolyfillHeaders({
      'Content-Type': 'application/json',
      'Authorization': 'Bearer abc',
    })
    expect(headers.get('content-type')).toBe('application/json')
    expect(headers.get('authorization')).toBe('Bearer abc')
  })

  it('should append headers case-insensitively', async () => {
    const { Headers: PolyfillHeaders } = await import('../polyfill-headers')
    const headers = new PolyfillHeaders()
    headers.append('X-Custom', 'value1')
    expect(headers.get('x-custom')).toBe('value1')
    expect(headers.get('X-Custom')).toBe('value1')
  })

  it('should join multiple appended values with comma', async () => {
    const { Headers: PolyfillHeaders } = await import('../polyfill-headers')
    const headers = new PolyfillHeaders()
    headers.append('Accept', 'text/html')
    headers.append('Accept', 'application/json')
    expect(headers.get('accept')).toBe('text/html, application/json')
  })

  it('should return null for missing headers', async () => {
    const { Headers: PolyfillHeaders } = await import('../polyfill-headers')
    const headers = new PolyfillHeaders()
    expect(headers.get('x-nonexistent')).toBeNull()
  })
})
