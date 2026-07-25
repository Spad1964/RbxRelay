const axios = require("axios");

const WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL;

/**
 * Forward a relayed event to Discord as an embed.
 *
 * No-op if DISCORD_WEBHOOK_URL is unset, so the relay still works without
 * Discord configured. The caller is responsible for handling/catching errors
 * (e.g. Discord being down) — a failed forward should not fail the relay.
 *
 * @param {object} event
 * @param {string} event.action           What happened (e.g. "join", "purchase").
 * @param {(string|number)} event.userId  Roblox user id.
 * @param {string} event.username         Roblox username.
 * @returns {Promise<void>}
 */
async function sendEvent({ action, userId, username }) {
  if (!WEBHOOK_URL) return;

  await axios.post(WEBHOOK_URL, {
    embeds: [
      {
        title: "RbxRelay Event",
        color: 0x00b06b,
        fields: [
          { name: "Action", value: String(action ?? "unknown"), inline: true },
          { name: "Username", value: String(username ?? "unknown"), inline: true },
          { name: "User ID", value: String(userId ?? "unknown"), inline: true },
        ],
        timestamp: new Date().toISOString(),
      },
    ],
  });
}

module.exports = { sendEvent };
