// CSRF bootstrap lifecycle (API-009). The token is held in memory only.
export function createCsrfStore(request) {
  let cached = null;
  let pending = null;
  let generation = 0;

  function invalidate() {
    generation += 1;
    cached = null;
    pending = null;
  }

  async function load(startedAt) {
    const data = await request();
    if (!data?.token) throw new Error("CSRF response did not include a token.");
    const value = {
      headerName: data.headerName || "X-XSRF-TOKEN",
      token: data.token,
    };
    if (startedAt === generation) cached = value;
    return value;
  }

  function get() {
    if (cached) return Promise.resolve(cached);
    if (!pending) {
      const current = load(generation).finally(() => {
        if (pending === current) pending = null;
      });
      pending = current;
    }
    return pending;
  }

  return { get, invalidate };
}
