import { HttpErrors } from "pizi-server-utils/errors"
import { AppId, Member, MemberDbAdapter } from "../members/members"
import { Room, RoomDbAdapter } from "../rooms/rooms"

/** The chat is an app too, for those who open its own address */
const CHAT = "chat"

/**
 * The first time in an app, the user joins it, with its first room, open to everybody.
 * The member that it returns only has this app. Without `appId`, on the address of the chat, all their apps: never save it.
 */
export async function enterApp({ id, username }: Pick<Member, "id" | "username">, appId?: string) {
    const enteredId = appId ?? CHAT
    if(!AppId.safeParse(enteredId).success) throw new HttpErrors.NotFound("app not found")
    const known = await MemberDbAdapter.findOne(id)
    const member = new Member({ ...known, id, username, appIds: [...new Set([...known?.appIds ?? [], enteredId])] })
    // The name may change in pizi-auth-server
    if(known?.username !== username || !known.appIds.includes(enteredId)) {
        await RoomDbAdapter.save(new Room({ id: `${enteredId}:everyone`, appId: enteredId, name: "Général" }))
        await MemberDbAdapter.save(member)
    }
    return appId ? new Member({ ...member, appIds: [appId] }) : member
}
