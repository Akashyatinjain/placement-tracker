import { AppError } from '@placepilot/backend/lib/errors';

async function readBoundedBody(request, maxBytes) {
  const tooLarge = () => new AppError('Request body is too large', 413, 'PAYLOAD_TOO_LARGE');
  if (Number(request.headers.get('content-length')) > maxBytes) throw tooLarge();
  if (!request.body) return Buffer.alloc(0);

  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        void reader.cancel().catch(() => {});
        throw tooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, length);
}

export async function readJson(request, { maxBytes = 512 * 1024, optional = false } = {}) {
  const body = await readBoundedBody(request, maxBytes);
  if (optional && body.length === 0) return {};
  try {
    return JSON.parse(body.toString('utf8'));
  } catch {
    throw new AppError('Request body must contain valid JSON', 400, 'INVALID_JSON');
  }
}

export async function readFormData(request, maxBytes) {
  const body = await readBoundedBody(request, maxBytes);
  try {
    return await new Response(body, {
      headers: { 'Content-Type': request.headers.get('content-type') || '' },
    }).formData();
  } catch {
    throw new AppError('Request body must contain valid multipart form data', 400, 'INVALID_FORM_DATA');
  }
}
