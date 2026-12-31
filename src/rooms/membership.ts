import { HttpErrors } from "pizi-server-utils/errors"
import { startReading, stopReading, type Member } from "../members/members"
import { deleteMessages, Message, MessageDbAdapter } from "../messages/messages"
import { getRoom, removeMember, RoomDbAdapter } from "./rooms"

async function addEvent(member: Member, roomId: string, event: Message["event"]) {
    const message = new Message({ roomId, authorId: member.id, event })
    await MessageDbAdapter.save(message)
    return message
}

/** The first time, there is a message for the others, but not in a conversation */
export async function joinRoom(member: Member, roomId: string) {
    const room = await getRoom(member, roomId)
    const isNew = await startReading(member.id, roomId)
    return { room, message: isNew && room.name ? await addEvent(member, roomId, "joined") : undefined }
}

/** The last member of a private room deletes it: nobody could read its messages anymore */
export async function leaveRoom(member: Member, roomId: string) {
    const known = await getRoom(member, roomId)
    if(!known.name) throw new HttpErrors.BadRequest("nobody can leave a conversation")
    const room = known.memberIds ? await removeMember(known, member.id) : known
    const wasIn = await stopReading(roomId, { id: member.id })
    if(room.memberIds?.length === 0) {
        await erase(roomId)
        return { room }
    }
    return { room, message: wasIn ? await addEvent(member, roomId, "left") : undefined }
}

export async function deleteRoom(member: Member, roomId: string) {
    const room = await getRoom(member, roomId)
    if(room.creatorId !== member.id) throw new HttpErrors.Forbidden("only its creator can delete a room")
    await erase(roomId)
    return room
}

/** An app may create this room again with the same id: nothing of the old one must stay */
async function erase(roomId: string) {
    await deleteMessages(roomId)
    await stopReading(roomId)
    // At the end: if something fails before, the creator can try again
    await RoomDbAdapter.delete(roomId)
}
