import { beforeAll, expect, test } from "bun:test"
import { enterApp } from "../apps/apps"
import { Member, MemberDbAdapter } from "../members/members"
import { countUnread, findMessages, Message, MessageDbAdapter, sendMessage } from "../messages/messages"
import { joinRoom } from "./membership"
import { createRoom, findRooms, openConversation } from "./rooms"

const [ada, bob, eve] = ["ada", "bob", "eve"].map(username => new Member({ username, appIds: ["chat"] }))

beforeAll(async () => {
    for(const member of [ada, bob, eve]) await MemberDbAdapter.save(member)
})

const getRoomIds = async (member: Member) => (await findRooms(member)).map(({ id }) => id)

test("a private room only exists for its members", async () => {
    const room = await createRoom(ada, { appId: "chat", name: "Secret", memberIds: [bob.id] })
    await sendMessage(ada, room.id, "hello")
    expect(await findMessages(bob, room.id)).toMatchObject([{ authorId: ada.id, text: "hello" }])
    expect(await getRoomIds(bob)).toContain(room.id)

    expect(await getRoomIds(eve)).not.toContain(room.id)
    await expect(findMessages(eve, room.id)).rejects.toThrow("room not found")
    await expect(sendMessage(eve, room.id, "hello")).rejects.toThrow("room not found")
})

test("everybody can use a public room", async () => {
    const room = await createRoom(ada, { appId: "chat", name: "Public" })
    expect(await getRoomIds(eve)).toEqual(expect.arrayContaining([room.id]))
    await sendMessage(eve, room.id, "hello")
    expect(await findMessages(bob, room.id)).toHaveLength(1)
})

test("an app only shows its rooms and its members, and the address of the chat shows all of them", async () => {
    const [zoe, max] = ["zoe", "max"].map(username => ({ id: crypto.randomUUID(), username }))
    const inWars = await enterApp(zoe, "wars")
    const warsOnly = await enterApp(max, "wars")
    const room = await createRoom(inWars, { appId: "wars", name: "Stratégie" })
    const everywhere = await enterApp(zoe)
    expect(await getRoomIds(inWars)).toEqual(["wars:everyone", room.id])
    expect(await getRoomIds(warsOnly)).toEqual(["wars:everyone", room.id])
    expect(await getRoomIds(everywhere)).toEqual(expect.arrayContaining([room.id, "wars:everyone", "chat:everyone"]))

    await expect(findMessages(warsOnly, "chat:everyone")).rejects.toThrow("room not found")
    await expect(createRoom(warsOnly, { appId: "chat", name: "Public" })).rejects.toThrow("app not found")
    await expect(openConversation(zoe.id, "chat", max.id)).rejects.toThrow("unknown member")
    await expect(enterApp(zoe, "$ne")).rejects.toThrow("app not found")
})

test("two members have only one conversation, even if both open it at the same time", async () => {
    const [room, sameRoom] = await Promise.all([openConversation(ada.id, "chat", bob.id), openConversation(bob.id, "chat", ada.id)])
    expect(sameRoom.id).toBe(room.id)
    expect((await getRoomIds(ada)).filter(id => id === room.id)).toHaveLength(1)
    expect(await getRoomIds(eve)).not.toContain(room.id)
})

test("with the id of an app, there is only one room, where only a member can add others", async () => {
    const newRoom = { appId: "chat", id: "partie-12", name: "Partie 12" }
    // He has never opened the chat
    const leo = { id: crypto.randomUUID(), username: "leo" }
    const room = await createRoom(ada, { ...newRoom, memberIds: [bob.id] })
    await expect(createRoom(eve, { ...newRoom, memberIds: [eve.id] })).rejects.toThrow("room not found")
    expect(await createRoom(bob, { ...newRoom, memberIds: [leo.id] })).toMatchObject({ id: room.id, memberIds: [ada.id, bob.id, leo.id] })
    expect(await getRoomIds(await enterApp(leo))).toContain(room.id)

    // A public room stays public
    const publicRoom = { appId: "chat", id: "strategie", name: "Stratégie" }
    await createRoom(ada, publicRoom)
    expect(await createRoom(eve, { ...publicRoom, memberIds: [eve.id] })).toMatchObject({ memberIds: undefined })
})

test("refuses a conversation with someone who has never opened the chat, or with oneself", async () => {
    await expect(openConversation(ada.id, "chat", crypto.randomUUID())).rejects.toThrow("unknown member")
    await expect(openConversation(ada.id, "chat", ada.id)).rejects.toThrow("two members")
})

test("gives the last 50 messages, the newest at the end", async () => {
    const room = await createRoom(ada, { appId: "chat", name: "Long" })
    for(let n = 0; n < 60; n++) await MessageDbAdapter.save(new Message({ roomId: room.id, authorId: ada.id, text: `${n}`, sentAt: new Date(n) }))
    const messages = await findMessages(ada, room.id)
    expect(messages.map(({ text }) => Number(text))).toEqual(Array.from({ length: 50 }, (_, n) => n + 10))
})

test("a member who changes their name keeps what they have read", async () => {
    const kim = await enterApp({ id: crypto.randomUUID(), username: "kim" })
    const room = await openConversation(ada.id, "chat", kim.id)
    await sendMessage(ada, room.id, "hello")
    expect(await countUnread(kim, room.id)).toBe(1)
    await joinRoom(kim, room.id)

    const renamed = await enterApp({ id: kim.id, username: "kimberly" })
    expect(renamed.username).toBe("kimberly")
    expect(await countUnread(renamed, room.id)).toBe(0)
    expect(await MemberDbAdapter.count({ id: kim.id })).toBe(1)
})
