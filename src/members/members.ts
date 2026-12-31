import { createDBAdapter, Model, mongoService } from "pizi-server-utils/data"
import { z } from "zod"

/** The start of the address of an app: "wars" for wars.example.com. See widget.js */
export const AppId = z.string().regex(/^[a-z0-9-]{1,63}$/)

/** Someone who has opened the chat at least once, with the id of their account in pizi-auth-server */
export class Member extends Model({
    username: z.string().trim().min(1).max(50),
    /** Where they have opened the chat */
    appIds: z.array(AppId)
}, {
    secret: {
        /** When they last read each room. For a public room, it also tells that they are in it */
        readAt: z.record(z.string(), z.date()).default({})
    }
}) {}

export const MemberDbAdapter = createDBAdapter(Member)

// Only this field, without save(): the member may read two rooms at the same time
const updateReadAt = (roomId: string, isKnown: boolean, filter: { id?: string }, change: "$set" | "$unset") =>
    mongoService.db!.collection("Members").updateMany({ ...filter, [`readAt.${roomId}`]: { $exists: isKnown } }, { [change]: { [`readAt.${roomId}`]: new Date() } })

/** Returns true only the first time, even if they open the room in two pages at once */
export const startReading = async (id: string, roomId: string) => (await updateReadAt(roomId, false, { id }, "$set")).modifiedCount > 0

/** Nothing if they have left the room: another page may still show it */
export const saveReadAt = (id: string, roomId: string) => updateReadAt(roomId, true, { id }, "$set")

/** For this member, or for everybody. Returns whether someone was in the room */
export const stopReading = async (roomId: string, filter: { id?: string } = {}) => (await updateReadAt(roomId, true, filter, "$unset")).modifiedCount > 0
