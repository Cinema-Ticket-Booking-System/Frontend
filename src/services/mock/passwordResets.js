
const PASSWORD_RESETS_STORAGE_KEY = "cinelux_password_resets";

function readPasswordResets() {
  try {
    const raw = window.localStorage.getItem(PASSWORD_RESETS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((entry) => entry?.token && entry?.email)
      : [];
  } catch {
    return [];
  }
}

function persistPasswordResets(resets) {
  try {
    window.localStorage.setItem(
      PASSWORD_RESETS_STORAGE_KEY,
      JSON.stringify(resets),
    );
  } catch {
    // Ignore storage access errors (private mode / quota)
  }
}

function createMockResetToken() {
  const bytes = new Uint8Array(24);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export { readPasswordResets, persistPasswordResets, createMockResetToken };
