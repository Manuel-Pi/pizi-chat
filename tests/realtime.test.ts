import { afterAll, beforeAll, expect, test } from "bun:test"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { io as connect, type Socket } from "socket.io-client"
import { Member, MemberDbAdapter } from "../members"
import { countUnread, findAudio } from "../messages"
import { startRealtime } from "../realtime"
import { getCookie } from "./getCookie"

const server = createServer()
const io = startRealtime(server)
const [ada, bob, eve] = ["ada", "bob", "eve"].map(username => new Member({ username }))
let sockets: Socket[]

/** Waits for the connection. Throws if it is refused */
async function open(extraHeaders: Record<string, string>) {
    const socket = connect(`http://localhost:${(server.address() as AddressInfo).port}`, { transports: ["websocket"], extraHeaders, forceNew: true, reconnection: false })
    await new Promise<void>((resolve, reject) => {
        socket.on("connect", resolve)
        socket.on("connect_error", reject)
    })
    return socket
}

const ask = (socket: Socket, event: string, data: unknown): Promise<string | null> => socket.timeout(1000).emitWithAck(event, data)
/** The next event, or "nothing" if the server had the time to send it but did not */
const next = (socket: Socket, event: string) => Promise.race([
    new Promise<any>(resolve => socket.once(event, resolve)),
    Bun.sleep(200).then(() => "nothing")
])

beforeAll(async () => {
    await new Promise<void>(resolve => server.listen(0, resolve))
    for(const member of [ada, bob, eve]) await MemberDbAdapter.save(member)
    sockets = await Promise.all([ada, bob, eve].map(member => open({ cookie: getCookie(member) })))
})

afterAll(() => io.close())

test("a private message only goes to the members of the room", async () => {
    const [adaSocket, bobSocket, eveSocket] = sockets
    const isTold = Promise.all([next(bobSocket, "rooms"), next(eveSocket, "rooms")])
    const roomId = await ask(adaSocket, "openConversation", bob.id)
    expect(await isTold).toEqual([undefined, "nothing"])

    const received = Promise.all([next(bobSocket, "message"), next(eveSocket, "message")])
    const id = await ask(adaSocket, "send", { roomId, content: "hello" })
    expect(await received).toEqual([{ id, roomId, authorId: ada.id, text: "hello", sentAt: expect.any(Number) }, "nothing"])

    expect(await ask(eveSocket, "send", { roomId, content: "hello" })).toBeNull()
    expect(await ask(eveSocket, "read", roomId)).toBeNull()
})

test("everybody receives a message of a public room, and reads it only once", async () => {
    const [adaSocket, bobSocket, eveSocket] = sockets
    const countForEve = async () => countUnread((await MemberDbAdapter.findOne(eve.id))!, "everyone")
    const received = Promise.all([next(bobSocket, "message"), next(eveSocket, "message")])
    await ask(adaSocket, "send", { roomId: "everyone", content: "hello" })
    expect(await received).toMatchObject([{ text: "hello" }, { text: "hello" }])
    expect(await countForEve()).toBe(1)
    expect(await countUnread(ada, "everyone")).toBe(0)

    const isRead = next(eveSocket, "read")
    await ask(eveSocket, "read", "everyone")
    expect(await isRead).toBe("everyone")
    expect(await countForEve()).toBe(0)
})

test("only the members of the room can hear a voice message", async () => {
    const [adaSocket, bobSocket] = sockets
    const roomId = await ask(adaSocket, "openConversation", bob.id)
    const received = next(bobSocket, "message")
    const content = { type: "audio/mp4", data: Buffer.from("sound") }
    const id = (await ask(adaSocket, "send", { roomId, content }))!
    const message = await received
    expect(message).toMatchObject({ id, authorId: ada.id })
    expect(message).not.toHaveProperty("text")

    expect(await findAudio(bob.id, id)).toMatchObject(content)
    await expect(findAudio(eve.id, id)).rejects.toThrow("room not found")
})

test("refuses an empty message, or anything else", async () => {
    for(const data of [{ roomId: "everyone", content: "  " }, { roomId: { $ne: null }, content: "hello" }, null,
        { roomId: "everyone", content: { type: "audio/mp4", data: Buffer.alloc(0) } },
        // The browsers would open it as a page of the chat
        { roomId: "everyone", content: { type: "text/html", data: Buffer.from("<script>") } }]) {
        expect(await ask(sockets[0], "send", data)).toBeNull()
    }
})

test("shows who is there", async () => {
    const kim = new Member({ username: "kim" })
    await MemberDbAdapter.save(kim)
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
