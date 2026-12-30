import { createDBAdapter, Model, mongoService } from "pizi-server-utils/data"
import { z } from "zod"

/** Someone who has opened the chat at least once, with the id of their account in pizi-auth-server */
export class Member extends Model({
    username: z.string().trim().min(1).max(50)
}, {
    secret: {
        /** When they last read each room */
        readAt: z.record(z.string(), z.date()).default({})
    }
}) {}

export const MemberDbAdapter = createDBAdapter(Member)

/** Created the first time. The name may change in pizi-auth-server */
export async function getMember({ id, username }: Pick<Member, "id" | "username">) {
    const member = await MemberDbAdapter.findOne(id)
    if(member?.username === username) return member
    const newMember = new Member({ ...member, id, username })
    await MemberDbAdapter.save(newMember)
    return newMember
}

/** Only this field: the member may read two rooms at the same time */
export async function saveReadAt(userId: string, roomId: string) {
    await mongoService.db!.collection("Members").updateOne({ id: userId }, { $set: { [`readAt.${roomId}`]: new Date() } })
}
