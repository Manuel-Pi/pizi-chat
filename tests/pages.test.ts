import { afterAll, beforeAll, expect, test } from "bun:test"
import { MongoMemoryReplSet } from "mongodb-memory-server"
import { OAuthToken, OAuthTokenDbAdapter, UserDbAdapter } from "pizi-server-utils/auth"
import { mongoService } from "pizi-server-utils/data"

let url: string
let mongo: MongoMemoryReplSet
let server: Bun.Subprocess

function getFreePort() {
    using socket = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } })
    return socket.port
}

beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
    process.env.MONGO_URL = mongo.getUri()
    const port = getFreePort()
    url = `http://localhost:${port}`
    server = Bun.spawn(["node", "dist/server.js"], {
        env: { ...process.env, NODE_ENV: "production", LOG_LEVEL: "error", PORT: String(port), SERVER_URL: url },
        stdout: "inherit",
        stderr: "inherit"
    })
    while(!await fetch(`${url}/healthz`).then(({ ok }) => ok, () => false)) {
        if(server.exitCode !== null) throw new Error("the server stopped")
        await Bun.sleep(100)
    }
    await mongoService.start()
}, 60_000)

afterAll(async () => {
    server?.kill()
    await mongoService.stop()
    await mongo?.stop()
})

const getHome = (headers = {}) => fetch(url, { headers }).then(response => response.text())

// Fails if the pages have their own copy of pizi-server-utils, or are served before the authentication
test("a page knows if the user is connected", async () => {
    expect(await getHome()).toContain("Vous n&#x27;êtes pas connecté.")

    const user = await UserDbAdapter.findOne({ username: process.env.SUPER_ADMIN_USERNAME })
    const accessToken = crypto.randomUUID()
    await OAuthTokenDbAdapter.save(new OAuthToken({
        userId: user!.id, clientId: process.env.OAUTH_CLIENT_ID, accessToken, accessTokenExpiresAt: new Date(Date.now() + 60_000)
    }))
    expect(await getHome({ authorization: `Bearer ${accessToken}` })).toContain("Vous êtes connecté.")
})
