require("dotenv").config();

const crypto = require("crypto");
const express = require("express");
const { sendEvent } = require("./discord");
const RobloxGroupManager = require("./groupManager");

const app = express();
const PORT = process.env.PORT || 3000;
const SHARED_SECRET = process.env.SHARED_SECRET;

// Fail fast: without a secret, the auth check below would let everyone in.
if (!SHARED_SECRET) {
  console.error("FATAL: SHARED_SECRET is not set. Refusing to start.");
  process.exit(1);
}

app.use(express.json());

/**
 * Constant-time comparison of a candidate secret against SHARED_SECRET.
 * Uses timingSafeEqual to avoid leaking the secret via response timing.
 *
 * @param {unknown} candidate  Value from the request body.
 * @returns {boolean} True only if it exactly matches SHARED_SECRET.
 */
function validSecret(candidate) {
  if (typeof candidate !== "string") return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(SHARED_SECRET);
  // timingSafeEqual throws on length mismatch, so length-check first.
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Lazily created so the relay still boots without Roblox credentials — the
// group client is only needed by /rank, and its constructor throws if the
// ROBLOX_COOKIE / ROBLOX_GROUP_ID env vars are missing.
let groupManager;
function getGroupManager() {
  if (!groupManager) groupManager = new RobloxGroupManager();
  return groupManager;
}

/** Liveness probe for uptime checks / load balancers. */
app.get("/health", (_req, res) => res.json({ status: "ok" }));

/**
 * Receive a relayed event from the Roblox game and forward it to Discord.
 *
 * Expected JSON body: { secret, userId, username, action }
 * Responds 403 on a bad secret, 400 on missing fields, 200 otherwise.
 * A Discord forwarding failure is logged but does not fail the request.
 */
app.post("/event", async (req, res) => {
  const { secret, userId, username, action } = req.body ?? {};

  if (!validSecret(secret)) {
    return res.status(403).json({ error: "Forbidden Access" });
  }
  if (!action || userId === undefined) {
    return res.status(400).json({ error: "Missing required fields: action, userId" });
  }

  console.log(`Action: ${action}, UserID: ${userId}, Username: ${username}`);

  try {
    await sendEvent({ action, userId, username });
  } catch (err) {
    console.error("Failed to forward event to Discord:", err.message);
  }

  res.status(200).json({ message: "Event received successfully" });
});

/**
 * Set a group member's rank via the Roblox group API. The game can't do this
 * itself, so it posts here and the relay performs the change with the group's
 * .ROBLOSECURITY cookie.
 *
 * Expected JSON body: { secret, userId, rank }
 * Responds 403 on a bad secret, 400 on missing fields, 502 on an API failure.
 */
app.post("/rank", async (req, res) => {
  const { secret, userId, rank } = req.body ?? {};

  if (!validSecret(secret)) {
    return res.status(403).json({ error: "Forbidden Access" });
  }
  if (userId === undefined || rank === undefined) {
    return res.status(400).json({ error: "Missing required fields: userId, rank" });
  }

  try {
    await getGroupManager().setRank(userId, rank);
    res.json({ message: "Rank updated" });
  } catch (err) {
    console.error("Rank update failed:", err.message);
    res.status(502).json({ error: "Rank update failed" });
  }
});

app.listen(PORT, () => console.log(`RbxRelay listening on port ${PORT}`));
