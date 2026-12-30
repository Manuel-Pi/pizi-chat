import { createContext, data, redirectDocument, type MiddlewareFunction } from "react-router"
import { userContext } from "pizi-server-utils/ssr"
import { getMember, type Member } from "../../members"

/** The connected user. Only in the pages under chat.tsx */
export const memberContext = createContext<Member>()

export const requireMember: MiddlewareFunction<Response> = async ({ context, url }) => {
    const user = context.get(userContext)
    if(user) return context.set(memberContext, await getMember({ id: user.id, username: user.username }))
    // In an iframe, pizi-auth-server cannot ask the password: trying again would never end
    if(url.searchParams.get("error") === "login_required") throw data(null, { status: 401 })
    throw redirectDocument(`/auth/login?${new URLSearchParams({ returnTo: url.pathname })}`)
}
