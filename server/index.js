require("dotenv").config();

const crypto = require("crypto");
const express = require("express");
const { sendEvent } = require("./discord");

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

app.listen(PORT, () => console.log(`RbxRelay listening on port ${PORT}`));
