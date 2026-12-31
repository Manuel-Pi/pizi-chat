import { afterAll, beforeAll, expect, test } from "bun:test"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { io as connect, type Socket } from "socket.io-client"
import { enterApp } from "../apps/apps"
import { Member, MemberDbAdapter } from "../members/members"
import { countUnread, findAudio } from "../messages/messages"
import { startRealtime } from "./realtime"
import { getCookie } from "../../tests/getCookie"

const server = createServer()
const io = startRealtime(server)
const [ada, bob, eve] = ["ada", "bob", "eve"].map(username => new Member({ username, appIds: ["chat"] }))
let sockets: Socket[]

/** Waits for the connection. Throws if it is refused */
async function open(extraHeaders: Record<string, string>, appId?: string) {
    const socket = connect(`http://localhost:${(server.address() as AddressInfo).port}`, { transports: ["websocket"], extraHeaders, auth: { appId }, forceNew: true, reconnection: false })
    await new Promise<void>((resolve, reject) => {
        socket.on("connect", resolve)
        socket.on("connect_error", reject)
    })
    return socket
}

const ask = (socket: Socket, event: string, data: unknown): Promise<string | null> => socket.timeout(1000).emitWithAck(event, data)
/** The last argument of the next event, or "nothing" if the server had the time to send it but did not */
const next = (socket: Socket, event: string) => Promise.race([
    new Promise<any>(resolve => socket.once(event, (...args) => resolve(args.at(-1)))),
    Bun.sleep(200).then(() => "nothing")
])

beforeAll(async () => {
    await new Promise<void>(resolve => server.listen(0, resolve))
    for(const member of [ada, bob, eve]) await enterApp(member)
    sockets = await Promise.all([ada, bob, eve].map(member => open({ cookie: getCookie(member) })))
})

afterAll(() => io.close())

test("a private message only goes to the members of the room", async () => {
    const [adaSocket, bobSocket, eveSocket] = sockets
    const isTold = Promise.all([next(bobSocket, "rooms"), next(eveSocket, "rooms")])
    const roomId = await ask(adaSocket, "openConversation", { appId: "chat", memberId: bob.id })
    expect(await isTold).toEqual([undefined, "nothing"])

    const received = Promise.all([next(bobSocket, "message"), next(eveSocket, "message")])
    const id = await ask(adaSocket, "send", { roomId, content: "hello" })
    expect(await received).toEqual([{ id, roomId, authorId: ada.id, text: "hello", sentAt: expect.any(Number) }, "nothing"])

    expect(await ask(eveSocket, "send", { roomId, content: "hello" })).toBeNull()
    expect(await ask(eveSocket, "read", roomId)).toBeNull()
})

test("everybody receives a message of a public room, and reads it only once", async () => {
    const [adaSocket, bobSocket, eveSocket] = sockets
    await Promise.all([next(bobSocket, "message"), ask(eveSocket, "join", "chat:everyone")])
    const countForEve = async () => countUnread((await MemberDbAdapter.findOne(eve.id))!, "chat:everyone")
    const received = Promise.all([next(bobSocket, "message"), next(eveSocket, "message")])
    await ask(adaSocket, "send", { roomId: "chat:everyone", content: "hello" })
    expect(await received).toMatchObject([{ text: "hello" }, { text: "hello" }])
    expect(await countForEve()).toBe(1)
    expect(await countUnread(ada, "chat:everyone")).toBe(0)

    const isRead = next(eveSocket, "read")
    await ask(eveSocket, "read", "chat:everyone")
    expect(await isRead).toBe("chat:everyone")
    expect(await countForEve()).toBe(0)
})

test("the others see who comes in a room, and all the pages leave a room that is closed", async () => {
    const [adaSocket, bobSocket, eveSocket] = sockets
    const adaPage = await open({ cookie: getCookie(ada) })
    const roomId = (await ask(adaSocket, "createRoom", { appId: "chat", name: "Secret", memberIds: [bob.id] }))!
    const isTold = Promise.all([next(adaSocket, "message"), next(eveSocket, "message")])
    await ask(bobSocket, "join", roomId)
    expect(await isTold).toEqual([expect.objectContaining({ roomId, authorId: bob.id, event: "joined" }), "nothing"])

    const isLeft = Promise.all([next(bobSocket, "closed"), next(adaSocket, "closed"), next(adaSocket, "message")])
    await ask(bobSocket, "leave", roomId)
    expect(await isLeft).toEqual([false, "nothing", expect.objectContaining({ event: "left" })])

    // The last one: nobody else must learn that this room existed
    const isDeleted = Promise.all([adaPage, bobSocket, eveSocket].map(socket => next(socket, "closed")))
    await ask(adaSocket, "leave", roomId)
    expect(await isDeleted).toEqual([false, "nothing", "nothing"])
    adaPage.close()

    const publicId = (await ask(adaSocket, "createRoom", { appId: "chat", name: "Public" }))!
    expect(await ask(eveSocket, "delete", publicId)).toBeNull()
    const isClosed = next(eveSocket, "closed")
    await ask(adaSocket, "delete", publicId)
    expect(await isClosed).toBe(true)
})

test("in an app, nothing comes from the other apps", async () => {
    const zoe = new Member({ username: "zoe", appIds: [] })
    const inWars = await open({ cookie: getCookie(zoe) }, "wars")
    const everywhere = await open({ cookie: getCookie(zoe) })
    const received = Promise.all([next(inWars, "message"), next(everywhere, "message")])
    await ask(sockets[0], "send", { roomId: "chat:everyone", content: "hello" })
    expect(await received).toEqual(["nothing", expect.objectContaining({ text: "hello" })])
    expect(await ask(inWars, "send", { roomId: "chat:everyone", content: "hello" })).toBeNull()
    for(const socket of [inWars, everywhere]) socket.close()
})

test("only the members of the room can hear a voice message", async () => {
    const [adaSocket, bobSocket] = sockets
    const roomId = await ask(adaSocket, "openConversation", { appId: "chat", memberId: bob.id })
    const received = next(bobSocket, "message")
    const content = { type: "audio/mp4", data: Buffer.from("sound") }
    const id = (await ask(adaSocket, "send", { roomId, content }))!
    const message = await received
    expect(message).toMatchObject({ id, authorId: ada.id })
    expect(message).not.toHaveProperty("text")

    expect(await findAudio(bob, id)).toMatchObject(content)
    await expect(findAudio(eve, id)).rejects.toThrow("room not found")
})

test("refuses an empty message, or anything else", async () => {
    for(const data of [{ roomId: "chat:everyone", content: "  " }, { roomId: { $ne: null }, content: "hello" }, null,
        { roomId: "chat:everyone", content: { type: "audio/mp4", data: Buffer.alloc(0) } },
        // The browsers would open it as a page of the chat
        { roomId: "chat:everyone", content: { type: "text/html", data: Buffer.from("<script>") } }]) {
        expect(await ask(sockets[0], "send", data)).toBeNull()
    }
})

test("shows who is there", async () => {
    const kim = new Member({ username: "kim", appIds: [] })
    const isIn = next(sockets[0], "online")
    const socket = await open({ cookie: getCookie(kim) })
    expect(await isIn).toContain(kim.id)
    const isOut = next(sockets[0], "online")
    socket.close()
    expect(await isOut).not.toContain(kim.id)
})

test("refuses someone who is not connected, and the page of another site", async () => {
    await expect(open({})).rejects.toThrow("not connected")
    await expect(open({ cookie: getCookie(ada), origin: "http://wars.pizi.localhost" })).rejects.toThrow()
})
