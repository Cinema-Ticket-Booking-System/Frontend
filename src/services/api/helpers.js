export function toLong(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const text = String(value ?? "").trim();
  if (text && Number.isFinite(Number(text))) return Number(text);
  return value;
}

export function toListPayload(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.content)) return data.content;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.items)) return data.items;
  return data == null ? [] : [data];
}

export function unsupportedLiveApi(feature) {
  const error = new Error(
    `${feature} is not part of the documented backend API and is only available in mock mode.`,
  );
  error.name = "ApiError";
  error.status = 501;
  error.code = "UNSUPPORTED_LIVE_ENDPOINT";
  error.isApiError = true;
  return error;
}
