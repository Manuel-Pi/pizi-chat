import { createContext, redirect, type MiddlewareFunction } from "react-router"
import { userContext } from "pizi-server-utils/ssr"
import { MemberDbAdapter, type Member } from "../../members"

/** The connected user. Only in the pages under chat.tsx */
export const memberContext = createContext<Member>()

export const requireMember: MiddlewareFunction<Response> = async ({ context }) => {
    const user = context.get(userContext)
    const member = user && await MemberDbAdapter.findOne(user.id)
    if(!member) throw redirect("/login")
    context.set(memberContext, member)
}
