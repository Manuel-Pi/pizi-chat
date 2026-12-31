import { Fragment, useCallback, useEffect, useRef, useState } from "react"
import { Link, Outlet, useLoaderData, useMatch, useNavigate, useParams, useResolvedPath, useRevalidator, type LoaderFunctionArgs } from "react-router"
import { faHouse } from "@fortawesome/free-solid-svg-icons/faHouse"
import { faPlus } from "@fortawesome/free-solid-svg-icons/faPlus"
import { Button, MenuApp, showAlert } from "pizi-react"
import { MemberDbAdapter } from "../../../members/members"
import { countUnread, MAX_UNREAD, type MessageView } from "../../../messages/messages"
import { findRooms } from "../../../rooms/rooms"
import { APP_NAME } from "../appName"
import { memberContext, requireMember } from "../member.server"
import { RoomList } from "../RoomList"
import { ask, socket } from "../socket.client"
import type { ChatContext } from "../useChat"

export const middleware = [requireMember]

export async function loader({ context }: LoaderFunctionArgs) {
    const me = context.get(memberContext)
    // shortcut: everybody at once, and a query for each room. With hundreds of them, the lists need pages
    const [members, rooms] = await Promise.all([MemberDbAdapter.find({ appIds: { $in: me.appIds } }, { sort: { username: 1, id: 1 } }), findRooms(me)])
    const usernames = new Map(members.map(({ id, username }) => [id, username]))
    return {
        myId: me.id,
        username: me.username,
        appIds: me.appIds,
        members: members.map(({ id, username, appIds }) => ({ id, username, appIds })),
        rooms: await Promise.all(rooms.map(async ({ id, appId, name, creatorId, memberIds: privateIds }) => {
            // In a public room, those who have opened it
            const memberIds = privateIds ?? members.filter(({ readAt }) => readAt[id]).map(({ id }) => id)
            const isMember = memberIds.includes(me.id)
            return {
                id,
                appId,
                // A conversation has the name of the other member
                title: name ?? usernames.get(memberIds.find(memberId => memberId !== me.id) ?? "") ?? "?",
                isPrivate: Boolean(privateIds),
                isConversation: !name,
                isMine: creatorId === me.id,
                isMember,
                memberIds,
                unread: isMember ? await countUnread(me, id) : 0
            }
        })),
        maxUnread: MAX_UNREAD
    }
}

const LINKS = [
    { to: "/", title: "Accueil", icon: faHouse },
    { to: "/rooms/new?app=chat", title: "Nouveau salon", icon: faPlus }
]

/** Only for the rooms where the user is */
const getUnread = (rooms: ChatContext["rooms"]): Record<string, number> => Object.fromEntries(rooms.filter(({ isMember }) => isMember).map(({ id, unread }) => [id, unread]))

export default function Chat() {
    const data = useLoaderData<typeof loader>()
    const { myId, username, appIds, members, rooms, maxUnread } = data
    const [received, setReceived] = useState<MessageView[]>([])
    const [unread, setUnread] = useState(() => getUnread(rooms))
    const [online, setOnline] = useState<Record<string, string[]>>({})
    const [isOffline, setOffline] = useState(false)
    const { revalidate } = useRevalidator()
    const navigate = useNavigate()
    const { appId: onlyAppId } = useParams()
    const isHome = useMatch(useResolvedPath(".").pathname)
    // A new one, opened in another page: the server must know it to send its messages
    const appKey = appIds.join()

    const isLoading = useRef(false)
    const load = useCallback(() => {
        isLoading.current = true
        revalidate()
    }, [revalidate])
    useEffect(() => {
        isLoading.current = false
        setUnread(getUnread(rooms))
    }, [rooms])

    useEffect(() => {
        // The list on its way may be older than this event: it would put the old numbers back
        const loadAgain = () => { if(isLoading.current) load() }
        socket.on("connect", () => {
            setOffline(false)
            // What came between the loader and the connection, or while it was lost
            load()
        })
        socket.on("disconnect", () => {
            setOffline(true)
            // Closed by the server, for example because the session is closed: Socket.io does not try again by itself
            if(!socket.active) socket.connect()
        })
        // The server refused: the session is closed, and the loader goes to the login page
        socket.on("connect_error", () => { if(!socket.active) load() })
        socket.on("rooms", load)
        socket.on("closed", async (roomId, isDeleted) => {
            if(location.pathname.endsWith(`/rooms/${roomId}`)) {
                if(isDeleted) showAlert("Ce salon a été supprimé.")
                // Before the list: loading the page of this room again could give an error
                await navigate(".", { replace: true })
            }
            load()
        })
        socket.on("online", (appId, userIds) => setOnline(online => ({ ...online, [appId]: userIds })))
        socket.on("read", roomId => {
            setUnread(unread => roomId in unread ? { ...unread, [roomId]: 0 } : unread)
            loadAgain()
        })
        socket.on("message", message => {
            setReceived(received => [...received, message])
            if(message.event || message.authorId === myId) return
            setUnread(unread => message.roomId in unread ? { ...unread, [message.roomId]: unread[message.roomId] + 1 } : unread)
            loadAgain()
        })
        socket.auth = { appId: onlyAppId }
        socket.connect()
        return () => { socket.off().disconnect() }
    }, [myId, onlyAppId, appKey, load, navigate])

    // The session may have been closed in another tab, on pizi-auth-server: the loader then goes to the login page
    useEffect(() => {
        const check = async () => {
            if(document.visibilityState !== "visible") return
            const response = await fetch("/auth/me").catch(() => null)
            // An error says nothing about the session
            if(response?.ok && !await response.json()) load()
        }
        document.addEventListener("visibilitychange", check)
        return () => document.removeEventListener("visibilitychange", check)
    }, [load])

    // For the button of widget.js, in the app that shows this page
    const totalUnread = Object.values(unread).reduce((total, count) => total + count, 0)
    useEffect(() => parent.postMessage({ unread: totalUnread }, "*"), [totalUnread])

    // piziChatApi, from the app around this page: an app only changes its own rooms
    useEffect(() => {
        async function answer({ source, origin, data, ports: [port] }: MessageEvent) {
            if(source !== parent || !port || !origin.includes(`//${onlyAppId}.`)) return
            if(data.openRoom) navigate(`rooms/${data.openRoom}`)
            port.postMessage(data.openRoom ?? await ask("createRoom", { ...data.createRoom, appId: onlyAppId }))
        }
        addEventListener("message", answer)
        return () => removeEventListener("message", answer)
    }, [onlyAppId, navigate])

    // Someone opened the chat for the first time
    const hasNewMember = appIds.some(appId => online[appId]?.some(id => !members.some(member => member.id === id && member.appIds.includes(appId))))
    useEffect(() => { if(hasNewMember) load() }, [hasNewMember, load])

    // "relative" where it scrolls: without it, the "sr-only" texts make the whole page scroll too.
    // MenuApp already has a <main>
    const Main = onlyAppId ? "main" : "div"
    const page = <div className={`flex ${onlyAppId ? "h-dvh" : isHome ? "flex-col-reverse md:h-[calc(100dvh-3rem)] md:flex-row" : "h-[calc(100dvh-3rem)]"}`}>
        <aside className={`${isHome ? "flex" : "hidden md:flex"} relative w-full flex-col gap-4 overflow-y-auto border-tertiary/30 p-4 md:w-72 md:shrink-0 md:border-r [&_ul]:m-0 [&_ul]:list-none [&_ul]:p-0`}>
            {appIds.map(appId => <Fragment key={appId}>
                {appIds.length > 1 && <h4 className="capitalize">{appId}</h4>}
                <nav aria-label={`Salons ${appId}`}>
                    <div className="flex items-center justify-between">
                        <h5>Salons</h5>
                        <Button appearance="simple" icon={faPlus} aria-label="Nouveau salon" nativeButton={false} render={<Link to={`rooms/new?app=${appId}`}/>}/>
                    </div>
                    <RoomList myId={myId} maxUnread={maxUnread} unread={unread} rooms={rooms.filter(room => room.appId === appId)} online={online[appId] ?? []}/>
                </nav>
            </Fragment>)}
            {onlyAppId && <p className="mt-auto mb-0 truncate text-sm text-muted">Connecté : {username}</p>}
        </aside>
        <Main className={`${isHome && onlyAppId ? "hidden md:flex" : "flex"} relative min-w-0 grow flex-col ${isHome ? "md:overflow-y-auto" : ""}`}>
            {isOffline && <p role="status" className="m-0 bg-warn p-1 text-center text-secondary">Connexion perdue. Nouvel essai…</p>}
            <Outlet context={{ ...data, received, online, unread, totalUnread } satisfies ChatContext}/>
        </Main>
    </div>
    // No bar in the small window of an app, which has its own
    if(onlyAppId) return page
    return <MenuApp logo={<img src="/icon.svg" alt="Accueil" className="size-8"/>} title={APP_NAME} user={username} links={LINKS}>{page}</MenuApp>
}
