const axios = require("axios");

const BASE = "https://groups.roblox.com/v1";

/**
 * Minimal authenticated Roblox group API client.
 *
 * Roblox write endpoints require two things:
 *   1. A `.ROBLOSECURITY` session cookie for authentication.
 *   2. An `x-csrf-token` header. You obtain it by making a request that Roblox
 *      rejects with `403` — the response then carries the token in its
 *      `x-csrf-token` header — and retrying the request with that token.
 *
 * ponytail: scaffold only. One read (`getInfo`) and one write
 * (`acceptJoinRequest`) example. Add rank/exile/etc. the same way — call
 * `#request`, which already handles the CSRF dance and caches the token.
 */
class RobloxGroupManager {
  /**
   * @param {string} [cookie]           `.ROBLOSECURITY` cookie. Defaults to env ROBLOX_COOKIE.
   * @param {(string|number)} [groupId] Target group id. Defaults to env ROBLOX_GROUP_ID.
   * @throws {Error} If cookie or groupId is missing.
   */
  constructor(cookie = process.env.ROBLOX_COOKIE, groupId = process.env.ROBLOX_GROUP_ID) {
    if (!cookie) throw new Error("ROBLOX_COOKIE is required for group management");
    if (!groupId) throw new Error("ROBLOX_GROUP_ID is required for group management");

    this.groupId = groupId;
    this.csrfToken = null;
    this.http = axios.create({
      headers: { Cookie: `.ROBLOSECURITY=${cookie}` },
    });
  }

  /**
   * Perform an authenticated request, transparently fetching and retrying with
   * the CSRF token on the first `403` response.
   *
   * @private
   * @param {string} method  HTTP method ("get", "post", ...).
   * @param {string} path    Path appended to the API base (e.g. "/groups/123").
   * @param {object} [data]  Optional request body.
   * @returns {Promise<import("axios").AxiosResponse>}
   */
  async #request(method, path, data) {
    const url = `${BASE}${path}`;
    try {
      return await this.http.request({
        method,
        url,
        data,
        headers: this.csrfToken ? { "x-csrf-token": this.csrfToken } : {},
      });
    } catch (err) {
      const token = err.response?.status === 403 && err.response.headers["x-csrf-token"];
      if (!token) throw err;
      this.csrfToken = token; // cache for subsequent calls
      return this.http.request({ method, url, data, headers: { "x-csrf-token": token } });
    }
  }

  /**
   * Fetch public group metadata (name, description, member count, owner, ...).
   *
   * @returns {Promise<object>} The group resource returned by Roblox.
   */
  async getInfo() {
    const { data } = await this.#request("get", `/groups/${this.groupId}`);
    return data;
  }

  /**
   * Accept a user's pending join request. Example write action.
   *
   * @param {(string|number)} userId  Roblox user id whose request to accept.
   * @returns {Promise<void>}
   */
  async acceptJoinRequest(userId) {
    await this.#request("post", `/groups/${this.groupId}/join-requests/users/${userId}`);
  }
}

module.exports = RobloxGroupManager;
