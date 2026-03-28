import { NextRequest, NextResponse } from 'next/server'

const BACKEND = 'https://nutrilens-9c3y.onrender.com'

async function handler(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params
  const backendPath = Array.isArray(path) ? path.join('/') : path
  const url = `${BACKEND}/${backendPath}`

  console.log('Proxying to:', url)

  const headers: Record<string, string> = {}
  req.headers.forEach((value, key) => {
    if (key !== 'host' && key !== 'content-length') {
      headers[key] = value
    }
  })

  const isMultipart = req.headers.get('content-type')?.includes('multipart/form-data')

  let body: BodyInit | null = null
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    body = isMultipart ? await req.blob() : await req.text()
  }

  const response = await fetch(url, {
    method: req.method,
    headers,
    body,
  })

  const responseHeaders = new Headers()
  response.headers.forEach((value, key) => {
    if (
      key !== 'content-encoding' &&
      key !== 'transfer-encoding' &&
      key !== 'content-length'
    ) {
      responseHeaders.set(key, value)
    }
  })
  responseHeaders.set('access-control-allow-origin', '*')

  // For SSE / streaming responses, pass through the raw body stream
  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('text/event-stream') && response.body) {
    return new NextResponse(response.body, {
      status: response.status,
      headers: responseHeaders,
    })
  }

  // For regular JSON responses, buffer as text
  const responseText = await response.text()
  return new NextResponse(responseText, {
    status: response.status,
    headers: responseHeaders,
  })
}

export const GET = handler
export const POST = handler
export const PUT = handler
export const DELETE = handler

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'access-control-allow-headers': '*',
    },
  })
}
