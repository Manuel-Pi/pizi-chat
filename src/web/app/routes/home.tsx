import { Link, useLoaderData, type LoaderFunctionArgs } from "react-router"
import { faEnvelope } from "@fortawesome/free-solid-svg-icons/faEnvelope"
import { faUsers } from "@fortawesome/free-solid-svg-icons/faUsers"
import { BarChart, Stat } from "pizi-react"
import { getActivity } from "../../../messages/messages"
import { APP_NAME } from "../appName"
import { countByDay } from "../countByDay"
import { memberContext } from "../member.server"
import { RoomIcon } from "../RoomIcon"
import { useTimeZone } from "../Time"
import { showUnread, useChat } from "../useChat"

const DAYS = 30

export async function loader({ context }: LoaderFunctionArgs) {
    const now = Date.now()
    return { now, ...await getActivity(context.get(memberContext), new Date(now - DAYS * 24 * 60 * 60 * 1000)) }
}

// chat.tsx loads its list again at each event: these numbers can wait for the next visit
export const shouldRevalidate = () => false

/** Only on the address of the chat: the window of an app has welcome.tsx. On a phone, the list of rooms is under it */
export default function Home() {
    const { now, hours, activeRooms } = useLoaderData<typeof loader>()
    const { username, appIds, rooms, online, unread, totalUnread, maxUnread } = useChat()
    const timeZone = useTimeZone()
    const unreadRoom = rooms.find(({ id }) => unread[id] > 0)

    return <div className="mx-auto w-full max-w-3xl p-4">
        <title>{APP_NAME}</title>
        <h1 className="truncate">Bonjour {username}</h1>
        <div className="grid grid-cols-2 gap-4">
            <Stat value={showUnread(totalUnread, maxUnread)} label="Messages non lus" icon={faEnvelope} to={unreadRoom && `/rooms/${unreadRoom.id}`}/>
            <Stat value={new Set(Object.values(online).flat()).size} label="En ligne" icon={faUsers}/>
        </div>
        <BarChart label={`Messages, ${DAYS} jours`} data={countByDay(hours, DAYS, now, timeZone)} className="mt-6"/>
        {/* Not on a phone: the list of rooms, just under, must stay on the first screen */}
        {activeRooms.length > 0 && <section className="hidden md:block">
            <h5 className="mt-6">Salons les plus actifs</h5>
            <ol className="m-0 flex list-none flex-col gap-3 p-0">
                {activeRooms.map(({ id, count }) => {
                    const room = rooms.find(room => room.id === id)
                    // Deleted since
                    if(!room) return
                    return <li key={id}>
                        <div className="flex items-center gap-2">
                            <RoomIcon room={room}/>
                            {/* One click must not bring in someone who is not there yet: see RoomList.tsx */}
                            {room.isMember ? <Link to={`/rooms/${id}`} className="truncate no-underline">{room.title}</Link> : <span className="truncate">{room.title}</span>}
                            {appIds.length > 1 && <span className="shrink-0 text-sm text-muted capitalize">{room.appId}</span>}
                            <span className="ml-auto">{count}<span className="sr-only"> messages</span></span>
                        </div>
                        <div className="mt-1 h-1.5 rounded-r-[4px] bg-main" style={{ width: `${count / activeRooms[0].count * 100}%` }}/>
                    </li>
                })}
            </ol>
        </section>}
    </div>
}
