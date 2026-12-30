import { createDBAdapter, Model } from "pizi-server-utils/data"
import { z } from "zod"
import { getRoom } from "./rooms"

export class Message extends Model({
    roomId: z.string(),
    authorId: z.uuid(),
    text: z.string().trim().min(1).max(2000),
    sentAt: z.date().default(() => new Date())
}) {}

export const MessageDbAdapter = createDBAdapter(Message)

export async function sendMessage(userId: string, roomId: string, text: string) {
    await getRoom(userId, roomId)
    const message = new Message({ roomId, authorId: userId, text })
    await MessageDbAdapter.save(message)
    return message
}

/** The last ones, from the oldest to the newest */
export async function findMessages(userId: string, roomId: string) {
    await getRoom(userId, roomId)
    const messages = await MessageDbAdapter.find({ roomId }, { sort: { sentAt: -1, id: 1 }, limit: 50 })
    return messages.reverse()
}
