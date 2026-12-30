import { createDBAdapter, Model } from "pizi-server-utils/data"
import { z } from "zod"

/** Someone who has opened the chat at least once, with the id of their account in pizi-auth-server */
export class Member extends Model({
    username: z.string()
}) {}

export const MemberDbAdapter = createDBAdapter(Member)
