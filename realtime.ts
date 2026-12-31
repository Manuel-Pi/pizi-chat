import type { IncomingMessage, Server as HttpServer } from "node:http"
import { authenticateSocketMiddleware, type UserRequest } from "pizi-server-utils/auth"
import { logger } from "pizi-server-utils/loggers"
import { Server } from "socket.io"
import { z } from "zod"
import { enterApp } from "./apps"
import type { Member } from "./members"
import { Audio, markAsRead, sendMessage, toMessageView, type MessageView } from "./messages"
import { createRoom, openConversation, type Room } from "./rooms"

/** What the server sends to the browsers */
export interface ServerEvents {
    message: (message: MessageView) => void
    /** The user has a new room: the page must load the list again */
    rooms: () => void
    /** This room has no unread message anymore: the user may have several pages open */
    read: (roomId: string) => void
    /** The ids of the users who are connected in this app */
    online: (appId: string, userIds: string[]) => void
}

// The browser sends the cookie even if the socket is opened by another app of the same domain
function isFromThisSite({ headers: { origin, host } }: IncomingMessage) {
    return !origin || URL.parse(origin)?.host === host
}

/** A page only receives what comes from its apps */
const getChannel = (appId: string, userId: string) => `${appId}:${userId}`

/** The members at this moment, not the ones of the connection */
export const getChannels = ({ appId, memberIds }: Room) => memberIds?.map(id => getChannel(appId, id)) ?? [appId]

export function startRealtime(httpServer: HttpServer) {
    const io = new Server<any, ServerEvents, any, { member: Member }>(httpServer, {
        serveClient: false,
        // Only one request for each connection
        transports: ["websocket"],
        // The longest voice message takes 500 kB, but an old browser may choose a better quality.
        // shortcut: sent in one piece, in less than 20 seconds (pingTimeout). Longer ones need an upload with HTTP
        maxHttpBufferSize: 2_000_000,
        allowRequest: (req, callback) => callback(null, isFromThisSite(req))
    })
    io.use(authenticateSocketMiddleware())
    io.use(async (socket, next) => {
        const { user } = (socket.request as UserRequest).token!
        const member = await enterApp({ id: user.id, username: user.username }, socket.handshake.auth.appId).catch(e => logger.error(e))
        if(member) socket.data.member = member
        next(member ? undefined : new Error("not connected"))
    })

    io.on("connection", socket => {
        const { member } = socket.data
        socket.join(member.appIds.flatMap(appId => [appId, getChannel(appId, member.id)]))

        function showOnline() {
            const members = [...io.sockets.sockets.values()].map(({ data }) => data.member)
            for(const appId of member.appIds) {
                io.to(appId).emit("online", appId, [...new Set(members.filter(({ appIds }) => appIds.includes(appId)).map(({ id }) => id))])
            }
        }
        socket.on("disconnect", showOnline)
        showOnline()

        /** Answers with the id of what was changed, or null if it failed */
        function listen<T>(event: string, schema: z.ZodType<T>, change: (data: T) => Promise<string>) {
            socket.on(event, async (data: unknown, answer: unknown) => {
                const id = await schema.parseAsync(data).then(change).catch(e => {
                    logger.error(e)
                    return null
                })
                if(typeof answer === "function") answer(id)
            })
        }

        listen("send", z.object({ roomId: z.string(), content: z.union([z.string(), Audio]) }), async ({ roomId, content }) => {
            const { room, message } = await sendMessage(member, roomId, content)
            io.to(getChannels(room)).emit("message", toMessageView(message))
            return message.id
        })
        listen("read", z.string(), async roomId => {
            const { appId } = await markAsRead(member, roomId)
            io.to(getChannel(appId, member.id)).emit("read", roomId)
            return roomId
        })
        listen("createRoom", z.object({ appId: z.string(), name: z.string(), memberIds: z.array(z.string()).optional() }), async ({ appId, name, memberIds }) => {
            const room = await createRoom(member.id, appId, name, memberIds)
            io.to(getChannels(room)).emit("rooms")
            return room.id
        })
        listen("openConversation", z.object({ appId: z.string(), memberId: z.string() }), async ({ appId, memberId }) => {
            const room = await openConversation(member.id, appId, memberId)
            io.to(getChannels(room)).emit("rooms")
            return room.id
        })
    })
    return io
}
