import { createHash, timingSafeEqual } from "node:crypto"
import { json, Router } from "express"
import { HttpErrors } from "pizi-server-utils/errors"
import { checkRequestMiddleware, ContentType } from "pizi-server-utils/utils"
import type { Server } from "socket.io"
import { z } from "zod"
import { AppId } from "./members"
import { getChannels } from "./realtime"
import { Room, RoomDbAdapter } from "./rooms"

const keys = Object.entries(z.record(AppId, z.string().min(32)).parse(JSON.parse(process.env.APP_KEYS ?? "{}")))
const hash = (text = "") => createHash("sha256").update(text).digest()

function getAppId(authorization?: string) {
    const app = keys.find(([, key]) => timingSafeEqual(hash(`Bearer ${key}`), hash(authorization)))
    if(!app) throw new HttpErrors.Unauthorized("wrong key")
    return app[0]
}

/** For the servers of the apps: with its key, each one creates rooms, only in its app */
export function getApiRouter(io: Server) {
    const router = Router()
    router.use((req, res, next) => {
        res.locals.appId = getAppId(req.headers.authorization)
        next()
    }, json())

    router.put("/rooms/:id", checkRequestMiddleware({
        contentType: ContentType.JSON,
        // Strict: with a wrong name for "memberIds", a private room would be open to everybody
        body: z.strictObject({ name: z.string(), memberIds: z.array(z.uuid()).min(1).optional() })
    }), async (req, res) => {
        const { appId } = res.locals
        const { id: name } = req.params as { id: string }
        if(!/^[a-z0-9-]{1,100}$/.test(name) || name === "everyone") throw new HttpErrors.BadRequest("invalid room id")
        const id = `${appId}:${name}`
        const before = await RoomDbAdapter.findOne(id)
        const room = new Room({ id, appId, ...req.body })
        await RoomDbAdapter.save(room)
        // The old members too: they do not see it anymore
        io.to([before, room].flatMap(room => room ? getChannels(room) : [])).emit("rooms")
        res.json({ id })
    })
    return router
}
