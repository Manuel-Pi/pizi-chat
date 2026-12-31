import { useOutletContext } from "react-router"
import type { MessageView } from "../../messages/messages"
import type { loader } from "./routes/chat"

/** What chat.tsx gives to the pages under it */
export type ChatContext = Awaited<ReturnType<typeof loader>> & {
    /** All the messages that came since the page is open, whatever the room */
    received: MessageView[]
    /** The ids of the users who are connected in each app */
    online: Record<string, string[]>
    /** By room, only for those where the user is */
    unread: Record<string, number>
    totalUnread: number
}

/** The server stops counting at "max" */
export const showUnread = (count: number, max: number) => count < max ? count : `${max - 1}+`

export const useChat = () => useOutletContext<ChatContext>()
