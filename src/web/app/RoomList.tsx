import { useState, type MouseEvent } from "react"
import { NavLink } from "react-router"
import { faHashtag } from "@fortawesome/free-solid-svg-icons/faHashtag"
import { faLock } from "@fortawesome/free-solid-svg-icons/faLock"
import { faUser } from "@fortawesome/free-solid-svg-icons/faUser"
import { Badge, Icon } from "pizi-react"
import { OnlineDot } from "./OnlineDot"
import type { ChatContext } from "./useChat"

export interface RoomListProps extends Pick<ChatContext, "myId" | "maxUnread" | "rooms"> {
    unread: Record<string, number>
    /** The ids of the users who are connected in this app */
    online: string[]
}

/** The rooms of an app. The user must click twice to enter one where they are not yet */
export function RoomList({ myId, maxUnread, rooms, unread, online }: RoomListProps) {
    const [clickedId, setClickedId] = useState<string>()
    const mustExplain = rooms.some(({ id }) => id === clickedId) || !rooms.some(({ isMember, isPrivate }) => isMember && !isPrivate)

    // Not "dblclick": two slow clicks, or two taps, are fine too
    function enter(event: MouseEvent, id: string) {
        // With the keyboard, once is enough
        if(!event.detail) return
        if(clickedId !== id) event.preventDefault()
        setClickedId(clickedId === id ? undefined : id)
    }

    return <>
        <ul>
            {rooms.map(({ id, title, isPrivate, isConversation, isMember, memberIds }) => {
                // In a conversation, only the other one matters
                const onlineCount = memberIds.filter(memberId => online.includes(memberId) && !(isConversation && memberId === myId)).length
                const [icon, kind] = isConversation ? [faUser, "conversation"] : isPrivate ? [faLock, "privé"] : [faHashtag, "public"]
                return <li key={id}>
                    <NavLink to={`rooms/${id}`} title={isMember ? undefined : "Double-cliquez pour entrer"} onClick={event => { if(!isMember) enter(event, id) }}
                        className={`flex touch-manipulation items-center gap-2 rounded-(--radius-pizi) px-2 py-1 no-underline select-none hover:bg-main/10 aria-[current=page]:bg-main/20 ${isMember ? "" : "text-muted"}`}>
                        {({ isActive }) => <>
                            <span role="img" aria-label={kind} className="text-muted"><Icon icon={icon} className="size-3"/></span>
                            <span className="truncate">{title}</span>
                            <span className="ml-auto flex shrink-0 items-center gap-2 text-sm text-muted">
                                {!isActive && unread[id] > 0 && <Badge appearance="fill">
                                    {unread[id] < maxUnread ? unread[id] : `${maxUnread - 1}+`}<span className="sr-only"> non lus</span>
                                </Badge>}
                                <OnlineDot isOnline={onlineCount > 0}/>
                                {!isConversation && onlineCount}
                                {(onlineCount > 0 || !isConversation) && <span className="sr-only"> en ligne</span>}
                            </span>
                        </>}
                    </NavLink>
                </li>
            })}
        </ul>
        {mustExplain && <p className="text-sm text-muted">Double-cliquez sur un salon pour y entrer.</p>}
    </>
}
