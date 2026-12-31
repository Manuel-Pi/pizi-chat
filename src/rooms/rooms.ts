import { randomUUID } from "node:crypto"
import { createDBAdapter, Model } from "pizi-server-utils/data"
import { HttpErrors } from "pizi-server-utils/errors"
import { z } from "zod"
import { AppId, MemberDbAdapter, type Member } from "../members/members"

export class Room extends Model({
    // Not always a UUID: see createRoom(), openConversation() and enterApp()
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

/** What a page or an app gives to create a room. Strict: with a wrong name for "memberIds", it would be public */
export const NewRoom = z.strictObject({
    appId: AppId,
    name: z.string(),
    /** Chosen by an app, to find its room again */
    id: z.string().regex(/^[a-z0-9-]{1,100}$/).optional(),
    memberIds: z.array(z.string()).optional()
})

/**
 * With `memberIds`, only them and the creator can see it. They may have never opened the chat.
 * If this `id` exists, nothing changes, except that a member can add others to a private room.
 */
export async function createRoom(member: Member, { appId, name, id, memberIds }: z.infer<typeof NewRoom>) {
    if(!member.appIds.includes(appId)) throw new HttpErrors.NotFound("app not found")
    const fullId = id && `${appId}:${id}`
    const known = fullId ? await RoomDbAdapter.findOne(fullId) : null
    // Refused if it is private, without this member
    if(known) await getRoom(member, known.id)
    const oldIds = known ? known.memberIds : memberIds && [member.id]
    const room = new Room({ id: fullId, appId, name, ...known, memberIds: oldIds && [...new Set([...oldIds, ...memberIds ?? []])] })
    await RoomDbAdapter.save(room)
    return room
}

export async function openConversation(userId: string, appId: string, otherId: string) {
    const memberIds = [userId, otherId].sort()
    if(userId === otherId) throw new HttpErrors.BadRequest("a conversation needs two members")
    if(await MemberDbAdapter.count({ id: { $in: memberIds }, appIds: appId }) < 2) throw new HttpErrors.BadRequest("unknown member")
    // The same id from both sides: they cannot have two conversations in an app
    const room = new Room({ id: [appId, ...memberIds].join(":"), appId, memberIds })
    await RoomDbAdapter.save(room)
    return room
}
