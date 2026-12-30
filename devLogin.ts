import { randomUUID } from "node:crypto"
import type { Request, Response } from "express"
import { OAuthToken, OAuthTokenDbAdapter } from "pizi-server-utils/auth"
import { encrypt } from "pizi-server-utils/utils"
import { Member, MemberDbAdapter } from "./members"

/** Returns the cookie of a new session */
export async function openSession(userId: string) {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000)
    const [accessToken, refreshToken] = [randomUUID(), randomUUID()]
    await OAuthTokenDbAdapter.save(new OAuthToken({
        userId, clientId: "dev-login", accessToken, refreshToken, accessTokenExpiresAt: expiresAt, refreshTokenExpiresAt: expiresAt
    }))
    return `__Host-token=${encrypt(JSON.stringify({ access_token: accessToken, refresh_token: refreshToken, user: { id: userId } }))}; Path=/; HttpOnly; Secure; SameSite=Lax`
}

/**
 * Connects anybody with only a name, to try the chat until the login of pizi-auth-server is ready.
 * Only for `bun dev`: this file is not in dist.
 */
export async function devLogin(req: Request, res: Response) {
    const username = String(req.query.username).trim()
    const member = await MemberDbAdapter.findOne({ username }) ?? new Member({ username })
    await MemberDbAdapter.save(member)
    res.setHeader("Set-Cookie", await openSession(member.id))
    res.redirect("/")
}
