/** Fetch JSON, and give up rather than leave someone staring at a spinner. */
export async function requestJson(url, { timeout = 22_000, ...options } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Post one form field. These services all take their question this way. */
export const postForm = (url, field, value, { headers, ...options } = {}) =>
  requestJson(url, {
    ...options,
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
    body: `${field}=${encodeURIComponent(value)}`,
  });
