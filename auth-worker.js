const SESSION_TTL_SECONDS = 8 * 60 * 60;
const OAUTH_STATE_COOKIE = "ews_oauth_state";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const origin = request.headers.get("Origin");

    if (request.method === "OPTIONS") {
      const headers = corsHeaders(origin, env);
      return headers
        ? new Response(null, { status: 204, headers })
        : jsonResponse({ error: "Origin tidak diizinkan." }, 403);
    }

    if (path === "/auth/login" && request.method === "GET") {
      if (!hasAuthConfig(env)) return textResponse("Konfigurasi OAuth belum lengkap.", 503);
      const state = randomHex(32);
      const callbackUrl = new URL("/auth/callback", request.url).href;
      const authorizeUrl = new URL("https://github.com/login/oauth/authorize");
      authorizeUrl.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
      authorizeUrl.searchParams.set("redirect_uri", callbackUrl);
      authorizeUrl.searchParams.set("scope", "read:user");
      authorizeUrl.searchParams.set("state", state);

      return new Response(null, {
        status: 302,
        headers: {
          Location: authorizeUrl.href,
          "Cache-Control": "no-store",
          "Set-Cookie": `${OAUTH_STATE_COOKIE}=${state}; Path=/auth/callback; HttpOnly; Secure; SameSite=Lax; Max-Age=600`
        }
      });
    }

    if (path === "/auth/callback" && request.method === "GET") {
      return handleCallback(request, env);
    }

    if (path === "/auth/session" && request.method === "GET") {
      const headers = corsHeaders(origin, env);
      if (!headers) return jsonResponse({ error: "Origin tidak diizinkan." }, 403);

      const token = bearerToken(request.headers.get("Authorization"));
      if (!token) return jsonResponse({ error: "Sesi tidak valid." }, 401, headers);
      const username = await verifySessionToken(token, env);
      if (!username) return jsonResponse({ error: "Sesi tidak valid atau kedaluwarsa." }, 401, headers);
      return jsonResponse({ username }, 200, headers);
    }

    return textResponse("Not found", 404);
  }
};

async function handleCallback(request, env) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state");
  const stateCookie = getCookie(request.headers.get("Cookie"), OAUTH_STATE_COOKIE);
  const clearStateCookie = `${OAUTH_STATE_COOKIE}=; Path=/auth/callback; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
  const appOrigin = validAppOrigin(env.APP_ORIGIN);

  if (!appOrigin || !hasAuthConfig(env)) {
    return callbackPage(appOrigin, { error: "Konfigurasi OAuth belum lengkap." }, clearStateCookie, 503);
  }
  if (!state || !stateCookie || state !== stateCookie) {
    return callbackPage(appOrigin, { error: "Verifikasi login gagal. Silakan coba lagi." }, clearStateCookie, 400);
  }
  if (url.searchParams.has("error") || !url.searchParams.get("code")) {
    return callbackPage(appOrigin, { error: "Login GitHub dibatalkan atau gagal." }, clearStateCookie, 400);
  }

  try {
    const callbackUrl = new URL("/auth/callback", request.url).href;
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": "Electrical-Wiring-Studio"
      },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code: url.searchParams.get("code"),
        redirect_uri: callbackUrl,
        state
      })
    });
    if (!tokenResponse.ok) {
      return callbackPage(appOrigin, { error: "GitHub tidak dapat memverifikasi login." }, clearStateCookie, 502);
    }
    const tokenData = await tokenResponse.json();
    if (!tokenData.access_token) {
      return callbackPage(appOrigin, { error: "GitHub tidak mengembalikan token akses." }, clearStateCookie, 502);
    }

    const userResponse = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Electrical-Wiring-Studio"
      }
    });
    if (!userResponse.ok) {
      return callbackPage(appOrigin, { error: "Identitas akun GitHub gagal dibaca." }, clearStateCookie, 502);
    }
    const user = await userResponse.json();
    if (typeof user.login !== "string" || user.login.toLowerCase() !== env.ALLOWED_GITHUB_USERNAME.toLowerCase()) {
      return callbackPage(appOrigin, { error: "Akun GitHub ini tidak diizinkan." }, clearStateCookie, 403);
    }

    const sessionToken = await createSessionToken(user.login, env);
    return callbackPage(appOrigin, { token: sessionToken, username: user.login }, clearStateCookie, 200);
  } catch {
    return callbackPage(appOrigin, { error: "Terjadi kendala saat menghubungi GitHub. Coba lagi." }, clearStateCookie, 502);
  }
}

function callbackPage(appOrigin, payload, cookie, status) {
  const message = JSON.stringify({ type: "ews-github-auth", ...payload }).replace(/</g, "\\u003c");
  const fallbackText = payload.error ? escapeHtml(payload.error) : "Login berhasil. Anda dapat menutup jendela ini.";
  const html = `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Login GitHub</title><body style="font:15px system-ui,sans-serif;background:#0b1120;color:#f1f5f9;padding:32px;text-align:center"><p>${fallbackText}</p><script>const payload=${message};if(window.opener){window.opener.postMessage(payload,${JSON.stringify(appOrigin || "")});window.close();}</script></body></html>`;
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
      "Referrer-Policy": "no-referrer",
      "Set-Cookie": cookie
    }
  });
}

async function createSessionToken(username, env) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: "ews-github-auth",
    username,
    iat: now,
    exp: now + SESSION_TTL_SECONDS
  };
  const encodedPayload = base64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signedContent = `ews.${encodedPayload}`;
  const key = await importSigningKey(env.SESSION_SECRET);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signedContent));
  return `${signedContent}.${base64Url(new Uint8Array(signature))}`;
}

async function verifySessionToken(token, env) {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "ews" || !env.SESSION_SECRET) return null;

  try {
    const signedContent = `${parts[0]}.${parts[1]}`;
    const signature = fromBase64Url(parts[2]);
    const key = await importSigningKey(env.SESSION_SECRET);
    const valid = await crypto.subtle.verify("HMAC", key, signature, new TextEncoder().encode(signedContent));
    if (!valid) return null;

    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[1])));
    if (payload.iss !== "ews-github-auth" || !Number.isInteger(payload.exp) || payload.exp <= Date.now() / 1000) return null;
    if (typeof payload.username !== "string" || payload.username.toLowerCase() !== env.ALLOWED_GITHUB_USERNAME.toLowerCase()) return null;
    return payload.username;
  } catch {
    return null;
  }
}

async function importSigningKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

function corsHeaders(origin, env) {
  if (!origin || origin !== validAppOrigin(env.APP_ORIGIN)) return null;
  return new Headers({
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization",
    "Access-Control-Max-Age": "600",
    "Cache-Control": "no-store",
    "Vary": "Origin"
  });
}

function validAppOrigin(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === value ? value : null;
  } catch {
    return null;
  }
}

function hasAuthConfig(env) {
  return Boolean(
    env.GITHUB_CLIENT_ID &&
    env.GITHUB_CLIENT_SECRET &&
    env.SESSION_SECRET &&
    env.ALLOWED_GITHUB_USERNAME &&
    validAppOrigin(env.APP_ORIGIN)
  );
}

function bearerToken(value) {
  const match = typeof value === "string" ? value.match(/^Bearer ([A-Za-z0-9._-]+)$/) : null;
  return match ? match[1] : null;
}

function getCookie(cookieHeader, name) {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    return part.slice(separator + 1).trim();
  }
  return null;
}

function randomHex(length) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function fromBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function jsonResponse(body, status, headers = new Headers()) {
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { status, headers });
}

function textResponse(body, status) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}
