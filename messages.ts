import { createDBAdapter, Model, mongoService } from "pizi-server-utils/data"
import { z } from "zod"
import { saveReadAt, type Member } from "./members"
import { getRoom } from "./rooms"

export class Message extends Model({
    roomId: z.string(),
    authorId: z.uuid(),
    text: z.string().trim().min(1).max(2000),
    sentAt: z.date().default(() => new Date())
}) {}

export const MessageDbAdapter = createDBAdapter(Message)

/** What the browser receives, from a page or from Socket.io, which has no dates */
export const toMessageView = ({ id, roomId, authorId, text, sentAt }: Message) => ({ id, roomId, authorId, text, sentAt: sentAt.getTime() })
export type MessageView = ReturnType<typeof toMessageView>

export async function sendMessage(userId: string, roomId: string, text: string) {
    const room = await getRoom(userId, roomId)
    const message = new Message({ roomId, authorId: userId, text })
    await MessageDbAdapter.save(message)
    return { room, message }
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
