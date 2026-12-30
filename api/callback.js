const COOKIE_NAME = "lavrik_cms_oauth_state";
const SITE_ORIGIN = "https://www.lavrik-swim.ru";

function html(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(body);
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return html(res, 405, "Method not allowed");
  }

  const cookies = Object.fromEntries(
    (req.headers.cookie || "").split(";").map((part) => {
      const index = part.indexOf("=");
      return index < 0
        ? ["", ""]
        : [part.slice(0, index).trim(), part.slice(index + 1).trim()];
    })
  );

  const state = req.query && req.query.state;
  const savedState = cookies[COOKIE_NAME];
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/api; Max-Age=0`
  );

  if (!state || !savedState || state !== savedState) {
    return html(res, 400, "OAuth state validation failed. Close this window and try again.");
  }

  if (req.query && req.query.error) {
    return html(res, 400, "GitHub authorization was not completed. You can close this window.");
  }

  const code = req.query && req.query.code;
  if (!code || !process.env.GITHUB_OAUTH_CLIENT_ID || !process.env.GITHUB_OAUTH_CLIENT_SECRET) {
    return html(res, 503, "CMS OAuth is not configured yet. Contact the site administrator.");
  }

  try {
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": "LAVRIK-SWIM-CMS"
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_OAUTH_CLIENT_ID,
        client_secret: process.env.GITHUB_OAUTH_CLIENT_SECRET,
        code,
        redirect_uri: "https://www.lavrik-swim.ru/api/callback",
        state
      })
    });

    if (!tokenResponse.ok) {
      return html(res, 502, "GitHub token exchange failed. Please try again later.");
    }

    const tokenData = await tokenResponse.json();
    if (!tokenData.access_token || tokenData.error) {
      return html(res, 401, "GitHub authorization failed. Close this window and try again.");
    }

    const message = "authorization:github:success:" + JSON.stringify({
      token: tokenData.access_token,
      provider: "github"
    });

    const safeMessage = JSON.stringify(message).replace(/</g, "\\u003c");
    return html(
      res,
      200,
      `<!doctype html><html lang="en"><meta charset="utf-8"><title>GitHub authorization</title><body><p>Authorization complete. This window will close.</p><script>if (window.opener) { window.opener.postMessage(${safeMessage}, ${JSON.stringify(SITE_ORIGIN)}); window.close(); }</script></body></html>`
    );
  } catch {
    return html(res, 502, "Could not complete GitHub authorization. Please try again later.");
  }
};
