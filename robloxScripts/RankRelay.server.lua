--[[
	RankRelay — example of driving RbxRelay from an actual Roblox game.

	A staff member types  "!setrank <username> <rank>"  in chat. A Roblox game
	server cannot change group ranks on its own, so it forwards the request to
	your RbxRelay server, which performs the change using the group's
	.ROBLOSECURITY cookie (see server/groupManager.js -> POST /rank).

	Setup:
	  1. Place this as a Script (RunContext = Server) in ServerScriptService.
	     It MUST run on the server — the shared secret below never reaches
	     clients from a server Script.
	  2. Enable HTTP: Home > Game Settings > Security > Allow HTTP Requests.
	  3. Fill in the config block.
]]

local Players = game:GetService("Players")
local HttpService = game:GetService("HttpService")

-- === Config ===
local RELAY_URL = "https://your-host/rank" -- RbxRelay POST /rank endpoint
local SHARED_SECRET = "your-shared-secret" -- must match the server's SHARED_SECRET
local GROUP_ID = 0 -- your Roblox group id
local MIN_STAFF_RANK = 100 -- minimum group rank allowed to run commands
-- ==============

-- Post a rank change to RbxRelay. Returns true on success.
local function requestSetRank(targetUserId, rank)
	local ok, err = pcall(function()
		HttpService:PostAsync(
			RELAY_URL,
			HttpService:JSONEncode({
				secret = SHARED_SECRET,
				userId = targetUserId,
				rank = rank,
			}),
			Enum.HttpContentType.ApplicationJson
		)
	end)
	if not ok then
		warn("[RankRelay] rank request failed:", err)
	end
	return ok
end

Players.PlayerAdded:Connect(function(player)
	player.Chatted:Connect(function(message)
		-- Gate commands behind a minimum group rank.
		if player:GetRankInGroup(GROUP_ID) < MIN_STAFF_RANK then
			return
		end

		local args = string.split(message, " ")
		if args[1]:lower() ~= "!setrank" or not args[2] or not args[3] then
			return
		end

		local rank = tonumber(args[3])
		if not rank then
			warn("[RankRelay] rank must be a number, got:", args[3])
			return
		end

		local ok, targetId = pcall(function()
			return Players:GetUserIdFromNameAsync(args[2])
		end)
		if not ok then
			warn("[RankRelay] unknown username:", args[2])
			return
		end

		if requestSetRank(targetId, rank) then
			print(("[RankRelay] %s set %s to rank %d"):format(player.Name, args[2], rank))
		end
	end)
end)
