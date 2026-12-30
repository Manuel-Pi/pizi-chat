import { beforeAll, expect, test } from "bun:test"
import { getMember, Member, MemberDbAdapter } from "../members"
import { countUnread, findMessages, markAsRead, Message, MessageDbAdapter, sendMessage } from "../messages"
import { createRoom, findRooms, openConversation } from "../rooms"

const [ada, bob, eve] = ["ada", "bob", "eve"].map(username => new Member({ username }))

beforeAll(async () => {
    for(const member of [ada, bob, eve]) await MemberDbAdapter.save(member)
})

const getRoomIds = async (member: Member) => (await findRooms(member.id)).map(({ id }) => id)

test("a private room only exists for its members", async () => {
    const room = await createRoom(ada.id, "Secret", [bob.id])
    await sendMessage(ada.id, room.id, "hello")
    expect(await findMessages(bob.id, room.id)).toMatchObject([{ authorId: ada.id, text: "hello" }])
    expect(await getRoomIds(bob)).toContain(room.id)

    expect(await getRoomIds(eve)).not.toContain(room.id)
    await expect(findMessages(eve.id, room.id)).rejects.toThrow("room not found")
    await expect(sendMessage(eve.id, room.id, "hello")).rejects.toThrow("room not found")
})

test("everybody can use a public room", async () => {
    const room = await createRoom(ada.id, "Public")
    expect(await getRoomIds(eve)).toEqual(expect.arrayContaining(["everyone", room.id]))
    await sendMessage(eve.id, room.id, "hello")
    expect(await findMessages(bob.id, room.id)).toHaveLength(1)
})

test("two members have only one conversation, even if both open it at the same time", async () => {
    const [room, sameRoom] = await Promise.all([openConversation(ada.id, bob.id), openConversation(bob.id, ada.id)])
    expect(sameRoom.id).toBe(room.id)
    expect((await getRoomIds(ada)).filter(id => id === room.id)).toHaveLength(1)
    expect(await getRoomIds(eve)).not.toContain(room.id)
})

test("refuses someone who has never opened the chat, and a conversation with oneself", async () => {
    await expect(createRoom(ada.id, "Secret", [crypto.randomUUID()])).rejects.toThrow("unknown member")
    await expect(openConversation(ada.id, crypto.randomUUID())).rejects.toThrow("unknown member")
    await expect(openConversation(ada.id, ada.id)).rejects.toThrow("two members")
})

test("gives the last 50 messages, the newest at the end", async () => {
    const room = await createRoom(ada.id, "Long")
    for(let n = 0; n < 60; n++) await MessageDbAdapter.save(new Message({ roomId: room.id, authorId: ada.id, text: `${n}`, sentAt: new Date(n) }))
    const messages = await findMessages(ada.id, room.id)
    expect(messages.map(({ text }) => Number(text))).toEqual(Array.from({ length: 50 }, (_, n) => n + 10))
})

test("a member who changes their name keeps what they have read", async () => {
    const kim = await getMember({ id: crypto.randomUUID(), username: "kim" })
    const room = await openConversation(ada.id, kim.id)
    await sendMessage(ada.id, room.id, "hello")
    expect(await countUnread(kim, room.id)).toBe(1)
    await markAsRead(kim.id, room.id)

    const renamed = await getMember({ id: kim.id, username: "kimberly" })
    expect(renamed.username).toBe("kimberly")
    expect(await countUnread(renamed, room.id)).toBe(0)
    expect(await MemberDbAdapter.count({ id: kim.id })).toBe(1)
})
