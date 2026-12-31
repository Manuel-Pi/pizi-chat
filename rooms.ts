import { randomUUID } from "node:crypto"
import { createDBAdapter, Model } from "pizi-server-utils/data"
import { HttpErrors } from "pizi-server-utils/errors"
import { z } from "zod"
import { AppId, MemberDbAdapter, type Member } from "./members"

export class Room extends Model({
    // Not always a UUID: see openConversation() and enterApp()
    id: z.string().default(randomUUID),
    appId: AppId,
    /** A conversation between two members has none */
    name: z.string().trim().min(1).max(50).optional(),
    /** Without them, the room is open to everybody in the app */
    memberIds: z.array(z.uuid()).optional()
}) {}

export const RoomDbAdapter = createDBAdapter(Room)

/** The only access rule, for the rooms and their messages */
const isOpenTo = ({ id, appIds }: Member) => ({ appId: { $in: appIds }, $or: [{ memberIds: null }, { memberIds: id }] })

export const findRooms = (member: Member) => RoomDbAdapter.find(isOpenTo(member), { sort: { name: 1, id: 1 } })

export async function getRoom(member: Member, id: string) {
    const room = await RoomDbAdapter.findOne({ id, ...isOpenTo(member) })
    // The same error if it is private: nobody can learn that it exists
    if(!room) throw new HttpErrors.NotFound("room not found")
    return room
}

async function checkMembers(appId: string, ids: string[]) {
    const uniqueIds = [...new Set(ids)]
    if(await MemberDbAdapter.count({ id: { $in: uniqueIds }, appIds: appId }) < uniqueIds.length) throw new HttpErrors.BadRequest("unknown member")
    return uniqueIds
}

/** With `memberIds`, only them and the creator can see it */
export async function createRoom(userId: string, appId: string, name: string, memberIds?: string[]) {
    const checkedIds = await checkMembers(appId, [userId, ...memberIds ?? []])
    const room = new Room({ appId, name, memberIds: memberIds && checkedIds })
    await RoomDbAdapter.save(room)
    return room
}

export async function openConversation(userId: string, appId: string, otherId: string) {
    const memberIds = await checkMembers(appId, [userId, otherId])
    if(memberIds.length < 2) throw new HttpErrors.BadRequest("a conversation needs two members")
    // The same id from both sides: they cannot have two conversations in an app
    const room = new Room({ id: [appId, ...memberIds.sort()].join(":"), appId, memberIds })
    await RoomDbAdapter.save(room)
    return room
}
