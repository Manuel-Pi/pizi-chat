import { createHmac } from "node:crypto"
import { encrypt } from "pizi-server-utils/utils"
import type { Member } from "../src/members/members"

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url")

/** The cookie of a connected user, with the token that pizi-auth-server signs for this app */
export function getCookie({ id, username }: Member) {
    const { OAUTH_CLIENT_ID, OAUTH_CLIENT_SECRET } = process.env
    const claims = { aud: OAUTH_CLIENT_ID, sub: id, username, exp: Date.now() / 1000 + 300 }
    const text = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}`
    const signature = createHmac("sha256", OAUTH_CLIENT_SECRET).update(text).digest("base64url")
    return `__Host-token=${encrypt(JSON.stringify({ access_token: `${text}.${signature}`, refresh_token: "" }))}`
}
