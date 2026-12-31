import { beforeAll, expect, test } from "bun:test"
import { mongoService } from "pizi-server-utils/data"
import { enterApp } from "../apps/apps"
import { Member, MemberDbAdapter } from "../members/members"
import { countUnread, findMessages, markAsRead, sendMessage } from "../messages/messages"
import { deleteRoom, joinRoom, leaveRoom } from "./membership"
import { createRoom, findRooms, getRoom, openConversation, Room, RoomDbAdapter } from "./rooms"

const [ada, bob, eve] = ["ada", "bob", "eve"].map(username => new Member({ username, appIds: ["chat"] }))

beforeAll(async () => {
    for(const member of [ada, bob, eve]) await enterApp(member)
})

const isIn = async ({ id }: Member, roomId: string) => Boolean((await MemberDbAdapter.findOne(id))!.readAt[roomId])
const getEvents = async (roomId: string) => (await findMessages(ada, roomId)).map(({ authorId, event }) => [authorId, event])

test("someone who opens a public room is in it until they leave, and the others see it only once", async () => {
    const { id } = await createRoom(ada, { appId: "chat", name: "Public" })
    await Promise.all([joinRoom(bob, id), joinRoom(bob, id)])
    expect(await getEvents(id)).toEqual([[bob.id, "joined"]])
    // Nobody wrote it
    expect(await countUnread(ada, id)).toBe(0)

    await leaveRoom(bob, id)
    expect(await isIn(bob, id)).toBe(false)
    // Another page still shows the room
    await markAsRead(bob, id)
    expect(await isIn(bob, id)).toBe(false)
    expect((await leaveRoom(bob, id)).message).toBeUndefined()

    await joinRoom(bob, id)
    expect(await getEvents(id)).toEqual([[bob.id, "joined"], [bob.id, "left"], [bob.id, "joined"]])
})

test("someone who leaves a private room cannot come back, and the last one deletes it", async () => {
    const { id } = await createRoom(ada, { appId: "chat", name: "Secret", memberIds: [bob.id, eve.id] })
    for(const member of [ada, bob, eve]) await joinRoom(member, id)
    await Promise.all([leaveRoom(bob, id), leaveRoom(eve, id)])
    expect(await getRoom(ada, id)).toMatchObject({ memberIds: [ada.id] })
    await expect(joinRoom(bob, id)).rejects.toThrow("room not found")

    await leaveRoom(ada, id)
    expect(await RoomDbAdapter.findOne(id)).toBeNull()
    expect(await mongoService.db!.collection("Messages").countDocuments({ roomId: id })).toBe(0)
})

test("only its creator can delete a room, and nothing of it stays", async () => {
    const newRoom = { appId: "chat", id: "partie-1", name: "Partie 1" }
    const { id } = await createRoom(ada, newRoom)
    // The creator does not change
    await createRoom(bob, newRoom)
    await joinRoom(bob, id)
    await sendMessage(bob, id, "hello")
    const { message } = await sendMessage(bob, id, { type: "audio/mp4", data: Buffer.from("sound") })
    const countAudios = () => mongoService.db!.collection<{ _id: string }>("Audios").countDocuments({ _id: message.id })
    expect(await countAudios()).toBe(1)
    await expect(deleteRoom(bob, id)).rejects.toThrow("only its creator")

    await deleteRoom(ada, id)
    expect((await findRooms(ada)).map(({ id }) => id)).not.toContain(id)
    expect(await countAudios()).toBe(0)
    // The app opens it again
    await createRoom(bob, newRoom)
    expect(await findMessages(bob, id)).toEqual([])
    expect(await isIn(bob, id)).toBe(false)
})

test("nobody can delete a room without a creator, nor leave a conversation", async () => {
    // Created before the creators were saved: the next one who opens it from the app does not become its creator
    await RoomDbAdapter.save(new Room({ id: "chat:old", appId: "chat", name: "Old" }))
    await createRoom(bob, { appId: "chat", id: "old", name: "Old" })
    const conversation = await openConversation(ada.id, "chat", bob.id)
    for(const id of ["chat:everyone", "chat:old", conversation.id]) await expect(deleteRoom(bob, id)).rejects.toThrow("only its creator")
    expect((await joinRoom(ada, conversation.id)).message).toBeUndefined()
    await expect(leaveRoom(ada, conversation.id)).rejects.toThrow("nobody can leave")
})
