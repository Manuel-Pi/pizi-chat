import { Fragment, useCallback, useEffect, useRef, useState } from "react"
import { Link, NavLink, Outlet, useLoaderData, useMatch, useNavigate, useParams, useResolvedPath, useRevalidator, type LoaderFunctionArgs } from "react-router"
import { faLock } from "@fortawesome/free-solid-svg-icons/faLock"
import { faPlus } from "@fortawesome/free-solid-svg-icons/faPlus"
import { Badge, Button, Icon } from "pizi-react"
import { MemberDbAdapter } from "../../../members/members"
import { countUnread, MAX_UNREAD, type MessageView } from "../../../messages/messages"
import { findRooms } from "../../../rooms/rooms"
import { memberContext, requireMember } from "../member.server"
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
        appIds: me.appIds,
        members: members.map(({ id, username, appIds }) => ({ id, username, appIds })),
        rooms: await Promise.all(rooms.map(async ({ id, appId, name, memberIds }) => ({
            id,
            appId,
            // A conversation has the name of the other member
            title: name ?? usernames.get(memberIds?.find(memberId => memberId !== me.id) ?? "") ?? "?",
            isPrivate: Boolean(memberIds),
            unread: await countUnread(me, id)
        }))),
        maxUnread: MAX_UNREAD
    }
}

const getUnread = (rooms: ChatContext["rooms"]) => Object.fromEntries(rooms.map(({ id, unread }) => [id, unread]))

export default function Chat() {
    const data = useLoaderData<typeof loader>()
    const { myId, appIds, members, rooms, maxUnread } = data
    const [received, setReceived] = useState<MessageView[]>([])
    const [unread, setUnread] = useState(() => getUnread(rooms))
    const [online, setOnline] = useState<Record<string, string[]>>({})
    const [isOffline, setOffline] = useState(false)
    const { revalidate } = useRevalidator()
    const navigate = useNavigate()
    const { appId: onlyAppId } = useParams()
    const isWelcome = useMatch(useResolvedPath(".").pathname)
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
        socket.on("online", (appId, userIds) => setOnline(online => ({ ...online, [appId]: userIds })))
        socket.on("read", roomId => {
            setUnread(unread => ({ ...unread, [roomId]: 0 }))
            loadAgain()
        })
        socket.on("message", message => {
            setReceived(received => [...received, message])
            if(message.authorId === myId) return
            setUnread(unread => ({ ...unread, [message.roomId]: (unread[message.roomId] ?? 0) + 1 }))
            loadAgain()
        })
        socket.auth = { appId: onlyAppId }
        socket.connect()
        return () => { socket.off().disconnect() }
    }, [myId, onlyAppId, appKey, load])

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

    async function openConversation(appId: string, memberId: string) {
        const roomId = await ask("openConversation", { appId, memberId })
        if(roomId) navigate(`rooms/${roomId}`)
    }

    const row = "flex w-full items-center gap-2 rounded-(--radius-pizi) px-2 py-1 text-left no-underline hover:bg-main/10"
    return <div className="flex h-dvh">
        <aside className={`${isWelcome ? "flex" : "hidden md:flex"} w-full flex-col gap-4 overflow-y-auto border-tertiary/30 p-4 md:w-72 md:shrink-0 md:border-r [&_ul]:m-0 [&_ul]:list-none [&_ul]:p-0`}>
            {appIds.map(appId => <Fragment key={appId}>
                {appIds.length > 1 && <h4 className="capitalize">{appId}</h4>}
                <nav aria-label={`Salons ${appId}`}>
                    <div className="flex items-center justify-between">
                        <h5>Salons</h5>
                        <Button appearance="simple" icon={faPlus} aria-label="Nouveau salon" nativeButton={false} render={<Link to={`rooms/new?app=${appId}`}/>}/>
                    </div>
                    <ul>
                        {rooms.filter(room => room.appId === appId).map(({ id, title, isPrivate }) => <li key={id}>
                            <NavLink to={`rooms/${id}`} className={`${row} aria-[current=page]:bg-main/20`}>
                                {({ isActive }) => <>
                                    <span className="truncate">{title}</span>
                                    {isPrivate && <span role="img" aria-label="privé" className="text-muted [&_svg]:size-3"><Icon icon={faLock}/></span>}
                                    {!isActive && unread[id] > 0 && <Badge appearance="fill" className="ml-auto">
                                        {unread[id] < maxUnread ? unread[id] : `${maxUnread - 1}+`}<span className="sr-only"> non lus</span>
                                    </Badge>}
                                </>}
                            </NavLink>
                        </li>)}
                    </ul>
                </nav>
                <section aria-label={`Personnes ${appId}`}>
                    <h5>Personnes</h5>
                    <ul>
                        {members.filter(member => member.id !== myId && member.appIds.includes(appId)).map(({ id, username }) => {
                            const isOnline = online[appId]?.includes(id)
                            return <li key={id}>
                                <button type="button" className={`${row} cursor-pointer`} onClick={() => openConversation(appId, id)}>
                                    <span aria-hidden className={`size-2 shrink-0 rounded-full ${isOnline ? "bg-success" : "bg-tertiary/40"}`}/>
                                    <span className="truncate">{username}</span>
                                    {isOnline && <span className="sr-only">en ligne</span>}
                                </button>
                            </li>
                        })}
                    </ul>
                </section>
            </Fragment>)}
            <p className="mt-auto mb-0 truncate text-sm text-muted">Connecté : {members.find(({ id }) => id === myId)?.username}</p>
        </aside>
        <main className={`${isWelcome ? "hidden md:flex" : "flex"} min-w-0 grow flex-col`}>
            {isOffline && <p role="status" className="m-0 bg-warn p-1 text-center text-secondary">Connexion perdue. Nouvel essai…</p>}
            <Outlet context={{ ...data, received } satisfies ChatContext}/>
        </main>
    </div>
}
