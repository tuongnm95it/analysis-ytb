import test from "node:test";
import assert from "node:assert/strict";
import { createAuthorizationUrl, parseAuthorizationResult } from "../lib/oauth.js";

const redirectUri = "https://gfhemlapncagnoapllkihdidcphdldcl.chromiumapp.org/oauth2";

test("authorization URL requests channel selection with read-only scopes", () => {
  const url = new URL(createAuthorizationUrl({
    clientId: "123-test.apps.googleusercontent.com",
    redirectUri,
    state: "random-state",
    scopes: ["https://www.googleapis.com/auth/youtube.readonly", "https://www.googleapis.com/auth/yt-analytics.readonly"]
  }));
  assert.equal(url.searchParams.get("redirect_uri"), redirectUri);
  assert.equal(url.searchParams.get("prompt"), "consent select_account");
  assert.equal(url.searchParams.get("response_type"), "token");
  assert.equal(url.searchParams.get("state"), "random-state");
  assert.equal(url.searchParams.get("scope").split(" ").length, 2);
});

test("OAuth redirect accepts valid token and rejects mismatched state or redirect", () => {
  const valid = `${redirectUri}#access_token=abc123&expires_in=3600&state=random-state`;
  assert.deepEqual(parseAuthorizationResult(valid, redirectUri, "random-state"), { accessToken: "abc123", expiresIn: 3600 });
  assert.throws(() => parseAuthorizationResult(valid, redirectUri, "other-state"), /không khớp/);
  assert.throws(() => parseAuthorizationResult(valid, `${redirectUri}/wrong`, "random-state"), /không khớp/);
  assert.throws(() => parseAuthorizationResult(`${redirectUri}#error=access_denied&state=random-state`, redirectUri, "random-state"), /access_denied/);
});
