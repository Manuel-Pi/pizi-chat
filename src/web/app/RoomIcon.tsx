import { faHashtag } from "@fortawesome/free-solid-svg-icons/faHashtag"
import { faLock } from "@fortawesome/free-solid-svg-icons/faLock"
import { faUser } from "@fortawesome/free-solid-svg-icons/faUser"
import { Icon } from "pizi-react"
import type { ChatContext } from "./useChat"

export function RoomIcon({ room: { isPrivate, isConversation } }: { room: ChatContext["rooms"][number] }) {
    const [icon, kind] = isConversation ? [faUser, "conversation"] : isPrivate ? [faLock, "privé"] : [faHashtag, "public"]
    return <span role="img" aria-label={kind} className="text-muted"><Icon icon={icon} className="size-3"/></span>
}
