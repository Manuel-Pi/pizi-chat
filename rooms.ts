import { randomUUID } from "node:crypto"
import { createDBAdapter, Model } from "pizi-server-utils/data"
import { HttpErrors } from "pizi-server-utils/errors"
import { z } from "zod"
import { MemberDbAdapter } from "./members"

export class Room extends Model({
    // Not always a UUID: see openConversation()
    id: z.string().default(randomUUID),
    /** A conversation between two members has none */
    name: z.string().trim().min(1).max(50).optional(),
    /** Without them, the room is open to everybody */
    memberIds: z.array(z.uuid()).optional()
}) {}

export const RoomDbAdapter = createDBAdapter(Room)

/** The only access rule, for the rooms and their messages */
const isOpenTo = (userId: string) => ({ $or: [{ memberIds: null }, { memberIds: userId }] })

export const findRooms = (userId: string) => RoomDbAdapter.find(isOpenTo(userId), { sort: { name: 1, id: 1 } })

export async function getRoom(userId: string, id: string) {
    const room = await RoomDbAdapter.findOne({ id, ...isOpenTo(userId) })
    // The same error if it is private: nobody can learn that it exists
    if(!room) throw new HttpErrors.NotFound("room not found")
    return room
}

async function checkMembers(ids: string[]) {
    const uniqueIds = [...new Set(ids)]
    if(await MemberDbAdapter.count({ id: { $in: uniqueIds } }) < uniqueIds.length) throw new HttpErrors.BadRequest("unknown member")
    return uniqueIds
}

/** With `memberIds`, only them and the creator can see it */
export async function createRoom(userId: string, name: string, memberIds?: string[]) {
    const room = new Room({ name, memberIds: memberIds && await checkMembers([userId, ...memberIds]) })
    await RoomDbAdapter.save(room)
    return room
}

export async function openConversation(userId: string, otherId: string) {
    const memberIds = await checkMembers([userId, otherId])
    if(memberIds.length < 2) throw new HttpErrors.BadRequest("a conversation needs two members")
    // The same id from both sides: they cannot have two conversations
    const room = new Room({ id: memberIds.sort().join(":"), memberIds })
    await RoomDbAdapter.save(room)
    return room
}
