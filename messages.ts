import { createDBAdapter, Model, mongoService } from "pizi-server-utils/data"
import { HttpErrors } from "pizi-server-utils/errors"
import { z } from "zod"
import { saveReadAt, type Member } from "./members"
import { getRoom } from "./rooms"

export class Message extends Model({
    roomId: z.string(),
    authorId: z.uuid(),
    /** A voice message has none: its sound is in Audios, with the same id */
    text: z.string().trim().min(1).max(2000).optional(),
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
export const toMessageView = ({ id, roomId, authorId, text, sentAt }: Message) => ({ id, roomId, authorId, text, sentAt: sentAt.getTime() })
export type MessageView = ReturnType<typeof toMessageView>

export async function sendMessage(userId: string, roomId: string, content: string | Audio) {
    const room = await getRoom(userId, roomId)
    const text = typeof content === "string" ? content : undefined
    const message = new Message({ roomId, authorId: userId, text })
    // Before the message, which must never come without its sound
    if(typeof content !== "string") await getAudios().insertOne({ _id: message.id, ...content })
    await MessageDbAdapter.save(message)
    return { room, message }
}

export async function findAudio(userId: string, messageId: string) {
    const message = await MessageDbAdapter.findOne(messageId)
    if(message) await getRoom(userId, message.roomId)
    const audio = message && await getAudios().findOne({ _id: message.id })
    if(!audio) throw new HttpErrors.NotFound("audio not found")
    return audio
}

/** The last ones, from the oldest to the newest */
export async function findMessages(userId: string, roomId: string) {
    await getRoom(userId, roomId)
    const messages = await MessageDbAdapter.find({ roomId }, { sort: { sentAt: -1, id: 1 }, limit: 50 })
    return messages.reverse()
}

export async function markAsRead(userId: string, roomId: string) {
    await getRoom(userId, roomId)
    await saveReadAt(userId, roomId)
}

export const MAX_UNREAD = 100

/** Stops at MAX_UNREAD. For a room that this member can see */
export function countUnread({ id, readAt }: Member, roomId: string) {
    return mongoService.db!.collection("Messages").countDocuments({
        roomId, authorId: { $ne: id }, sentAt: { $gt: readAt[roomId] ?? new Date(0) }
    }, { limit: MAX_UNREAD })
}
