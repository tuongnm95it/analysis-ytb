export function createAuthorizationUrl({ clientId, redirectUri, state, scopes, prompt = "consent select_account" }) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "token");
  url.searchParams.set("scope", scopes.join(" "));
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", prompt);
  return url.href;
}

export function parseAuthorizationResult(responseUrl, redirectUri, expectedState) {
  const url = new URL(responseUrl);
  if (`${url.origin}${url.pathname}` !== redirectUri) throw new Error("Địa chỉ chuyển về OAuth không khớp.");
  const params = new URLSearchParams(url.hash.slice(1));
  if (params.get("state") !== expectedState) throw new Error("Mã xác minh OAuth không khớp.");
  if (params.has("error")) throw new Error(`Google từ chối kết nối: ${params.get("error")}`);
  const accessToken = params.get("access_token");
  const expiresIn = Number(params.get("expires_in"));
  if (!accessToken || !Number.isFinite(expiresIn) || expiresIn <= 0) throw new Error("Google không trả access token hợp lệ.");
  return { accessToken, expiresIn };
}
