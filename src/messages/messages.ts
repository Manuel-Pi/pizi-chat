import { createDBAdapter, Model, mongoService } from "pizi-server-utils/data"
import { HttpErrors } from "pizi-server-utils/errors"
import { z } from "zod"
import { saveReadAt, type Member } from "../members/members"
import { findRooms, getRoom } from "../rooms/rooms"

export class Message extends Model({
    roomId: z.string(),
    authorId: z.uuid(),
    /** A voice message has none: its sound is in Audios, with the same id */
    text: z.string().trim().min(1).max(2000).optional(),
    /** Not written by the author: they came in the room, or left it. See membership.ts */
    event: z.enum(["joined", "left"]).optional(),
    sentAt: z.date().default(() => new Date())
}) {}

export const MessageDbAdapter = createDBAdapter(Message)

/** What AudioRecorder.tsx records. The browser of the others receives this type: never one that it could open as a page */
export const Audio = z.object({
    type: z.enum(["audio/mp4", "audio/webm"]),
    data: z.instanceof(Buffer).refine(({ length }) => length > 0)
})
type Audio = z.infer<typeof Audio>

// Not in the messages: a page reads 50 of them, but not their sounds
const getAudios = () => mongoService.db!.collection<Audio & { _id: string }>("Audios", { promoteBuffers: true })

/** What the browser receives, from a page or from Socket.io, which has no dates */
export const toMessageView = ({ id, roomId, authorId, text, event, sentAt }: Message) => ({ id, roomId, authorId, text, event, sentAt: sentAt.getTime() })
export type MessageView = ReturnType<typeof toMessageView>

export async function sendMessage(member: Member, roomId: string, content: string | Audio) {
    const room = await getRoom(member, roomId)
    const text = typeof content === "string" ? content : undefined
    const message = new Message({ roomId, authorId: member.id, text })
    // Before the message, which must never come without its sound
    if(typeof content !== "string") await getAudios().insertOne({ _id: message.id, ...content })
    await MessageDbAdapter.save(message)
    return { room, message }
}

export async function findAudio(member: Member, messageId: string) {
    const message = await MessageDbAdapter.findOne(messageId)
    if(message) await getRoom(member, message.roomId)
    const audio = message && await getAudios().findOne({ _id: message.id })
    if(!audio) throw new HttpErrors.NotFound("audio not found")
    return audio
}

/** The last ones, from the oldest to the newest */
export async function findMessages(member: Member, roomId: string) {
    await getRoom(member, roomId)
    const messages = await MessageDbAdapter.find({ roomId }, { sort: { sentAt: -1, id: 1 }, limit: 50 })
    return messages.reverse()
}

export async function markAsRead(member: Member, roomId: string) {
    const room = await getRoom(member, roomId)
    await saveReadAt(member.id, roomId)
    return room
}

/** With their sounds */
export async function deleteMessages(roomId: string) {
    const audios = await MessageDbAdapter.find({ roomId, text: null, event: null } as object)
    await getAudios().deleteMany({ _id: { $in: audios.map(({ id }) => id) } })
    await MessageDbAdapter.deleteMany({ roomId })
}

export const MAX_UNREAD = 100

/** Stops at MAX_UNREAD. For a room that this member can see */
export function countUnread({ id, readAt }: Member, roomId: string) {
    return mongoService.db!.collection("Messages").countDocuments({
        roomId, event: null, authorId: { $ne: id }, sentAt: { $gt: readAt[roomId] ?? new Date(0) }
    }, { limit: MAX_UNREAD })
}

/** What was written since this date, only in the rooms that this member can see: in each hour, and in the most active rooms */
export async function getActivity(member: Member, since: Date) {
    const rooms = await findRooms(member)
    // shortcut: reads all these messages at each visit. With hundreds of thousands of them, keep a count for each day
    const [{ hours, activeRooms }] = await mongoService.db!.collection("Messages").aggregate<{ hours: { _id: Date, count: number }[], activeRooms: { _id: string, count: number }[] }>([
        { $match: { roomId: { $in: rooms.map(({ id }) => id) }, event: null, sentAt: { $gte: since } } },
        { $facet: {
            hours: [{ $sortByCount: { $dateTrunc: { date: "$sentAt", unit: "hour" } } }],
            activeRooms: [{ $sortByCount: "$roomId" }, { $limit: 5 }]
        } }
    ]).toArray()
    return {
        hours: hours.map(({ _id, count }) => ({ hour: _id.getTime(), count })),
        activeRooms: activeRooms.map(({ _id, count }) => ({ id: _id, count }))
    }
}
