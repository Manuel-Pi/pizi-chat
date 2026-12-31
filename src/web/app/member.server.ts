import { createContext, data, redirectDocument, type MiddlewareFunction } from "react-router"
import { HttpErrors } from "pizi-server-utils/errors"
import { userContext } from "pizi-server-utils/ssr"
import { enterApp } from "../../apps/apps"
import type { Member } from "../../members/members"

/** The connected user. Only in the pages under chat.tsx */
export const memberContext = createContext<Member>()

/** For catch(): shows the page of the wrong addresses */
export function throwNotFound(e: unknown): never {
    throw e instanceof HttpErrors.NotFound ? data(null, { status: 404 }) : e
}

export const requireMember: MiddlewareFunction<Response> = async ({ context, params, url }) => {
    const user = context.get(userContext)
    if(user) return context.set(memberContext, await enterApp({ id: user.id, username: user.username }, params.appId).catch(throwNotFound))
    // In an iframe, pizi-auth-server cannot ask the password: trying again would never end
    if(url.searchParams.get("error") === "login_required") throw data(null, { status: 401 })
    throw redirectDocument(`/auth/login?${new URLSearchParams({ returnTo: url.pathname })}`)
}
