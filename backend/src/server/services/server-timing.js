export function requestTiming() {
  const start = performance.now();
  let previous = start;
  const parts = [];
  return {
    mark(name) {
      const now = performance.now();
      parts.push(`${name};dur=${(now - previous).toFixed(1)}`);
      previous = now;
    },
    response(response) {
      response.headers.set('Server-Timing', [...parts, `total;dur=${(performance.now() - start).toFixed(1)}`].join(', '));
      return response;
    },
  };
}
