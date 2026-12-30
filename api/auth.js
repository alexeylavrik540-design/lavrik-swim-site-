const crypto = require("node:crypto");

const CALLBACK_URL = "https://www.lavrik-swim.ru/api/callback";
const COOKIE_NAME = "lavrik_cms_oauth_state";

function send(res, status, body, headers = {}) {
  res.statusCode = status;
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  res.end(body);
}

module.exports = function handler(req, res) {
  if (req.method !== "GET") {
    return send(res, 405, "Method not allowed", { Allow: "GET" });
  }

  if (!process.env.GITHUB_OAUTH_CLIENT_ID) {
    return send(res, 503, "CMS OAuth is not configured yet.");
  }

  const provider = req.query && req.query.provider;
  if (provider && provider !== "github") {
    return send(res, 400, "Unsupported OAuth provider.");
  }

  const state = crypto.randomBytes(32).toString("hex");
  const authorize = new URL("https://github.com/login/oauth/authorize");
  authorize.searchParams.set("client_id", process.env.GITHUB_OAUTH_CLIENT_ID);
  authorize.searchParams.set("redirect_uri", CALLBACK_URL);
  authorize.searchParams.set("scope", "repo");
  authorize.searchParams.set("state", state);

  res.statusCode = 302;
  res.setHeader("Location", authorize.toString());
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${state}; HttpOnly; Secure; SameSite=Lax; Path=/api; Max-Age=600`
  );
  res.end();
};
