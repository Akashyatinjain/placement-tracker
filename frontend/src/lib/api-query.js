export async function fetchApiData(
  path,
  { signal, includeMeta = false, priority, timeoutMs = 15000, headers, ...fetchOptions } = {},
) {
  const timeout = AbortSignal.timeout(timeoutMs);
  const resolvedHeaders =
    fetchOptions.body && !(fetchOptions.body instanceof FormData)
      ? { 'Content-Type': 'application/json', ...headers }
      : headers;

  const response = await fetch(path, {
    ...fetchOptions,
    ...(resolvedHeaders ? { headers: resolvedHeaders } : {}),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    priority,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    const error = new Error(
      payload?.error?.details?.[0]?.message ||
        payload?.error?.message ||
        'The request failed. Please try again.',
    );
    error.status = response.status;
    throw error;
  }
  return includeMeta ? payload : payload.data;
}
