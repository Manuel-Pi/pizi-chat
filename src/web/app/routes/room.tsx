import { Fragment, useEffect, useState, type SubmitEvent } from "react"
import { useLoaderData, type LoaderFunctionArgs } from "react-router"
import { faMicrophone } from "@fortawesome/free-solid-svg-icons/faMicrophone"
import { faPaperPlane } from "@fortawesome/free-solid-svg-icons/faPaperPlane"
import { Button, TextInput } from "pizi-react"
import { findMessages, toMessageView } from "../../../messages/messages"
import { AudioRecorder } from "../AudioRecorder"
import { memberContext, throwNotFound } from "../member.server"
import { RoomActions } from "../RoomActions"
import { RoomHeader } from "../RoomHeader"
import { ask, socket } from "../socket.client"
import { Time } from "../Time"
import { useChat } from "../useChat"

export async function loader({ context, params }: LoaderFunctionArgs) {
    const messages = await findMessages(context.get(memberContext), params.id!).catch(throwNotFound)
    return { roomId: params.id!, messages: messages.map(toMessageView) }
}

export default function RoomPage() {
    const { roomId, messages: loaded } = useLoaderData<typeof loader>()
    const { myId, members, rooms, received } = useChat()
    // A message can be in both lists
    const messages = [...new Map([...loaded, ...received.filter(message => message.roomId === roomId)].map(message => [message.id, message])).values()]
        .sort((a, b) => a.sentAt - b.sentAt)
    const lastId = messages.at(-1)?.id
    const room = rooms.find(({ id }) => id === roomId)

    // Not in "read": after the user has left the room, a page that still shows it would bring them back
    useEffect(() => { socket.emit("join", roomId) }, [roomId])

    useEffect(() => {
        let isShown = false
        const read = () => { if(isShown && document.visibilityState === "visible") socket.emit("read", roomId) }
        // When widget.js hides this page, visibilityState is still "visible"
        const observer = new IntersectionObserver(entries => {
            isShown = entries.at(-1)!.isIntersecting
            read()
        })
        observer.observe(document.documentElement)
        document.addEventListener("visibilitychange", read)
        return () => {
            observer.disconnect()
            document.removeEventListener("visibilitychange", read)
        }
    }, [roomId, lastId])

    // Another room starts again: its text field, and the place in its messages
    return <Fragment key={roomId}>
        <RoomHeader title={room?.title ?? ""} appId={room?.appId}>
            {room && !room.isConversation && <RoomActions room={room}/>}
        </RoomHeader>
        {/* Reversed: the browser stays at the bottom by itself when a message comes */}
        <div className="flex min-h-0 grow flex-col-reverse overflow-y-auto p-4" tabIndex={0}>
            <div role="log" aria-label="Messages" className="flex flex-col gap-3">
                {messages.map(({ id, authorId, text, event, sentAt }) => {
                    const isMine = authorId === myId
                    const username = members.find(member => member.id === authorId)?.username ?? "?"
                    if(event) return <p key={id} className="m-0 self-center text-center text-sm text-muted">
                        {isMine ? "Vous avez" : `${username} a`} {event === "joined" ? "rejoint" : "quitté"} le salon · <Time value={sentAt}/>
                    </p>
                    return <article key={id} className={`flex max-w-[80%] flex-col ${isMine ? "items-end self-end" : "items-start self-start"}`}>
                        <span className="text-sm text-muted">{isMine ? "Moi" : username} · <Time value={sentAt}/></span>
                        {text === undefined
                            ? <audio controls preload="metadata" src={`/audio/${id}`} aria-label="Message vocal" className="max-w-full"/>
                            : <p className={`m-0 rounded-(--radius-pizi) px-3 py-1 wrap-anywhere whitespace-pre-wrap ${isMine ? "bg-main text-secondary" : "bg-tertiary/20"}`}>{text}</p>}
                    </article>
                })}
            </div>
        </div>
        <MessageForm roomId={roomId}/>
    </Fragment>
}

function MessageForm({ roomId }: { roomId: string }) {
    const [isSending, setSending] = useState(false)
    const [isRecording, setRecording] = useState(false)

    async function send(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault()
        const form = event.currentTarget
        const content = String(new FormData(form).get("text")).trim()
        // Not "required": the field is empty after each message, and would show an error at the next click elsewhere
        if(!content) return
        setSending(true)
        // If it failed, the text stays there
        if(await ask("send", { roomId, content })) form.reset()
        setSending(false)
    }

    return <>
        {isRecording && <AudioRecorder roomId={roomId} onEnd={() => setRecording(false)}/>}
        {/* Hidden, to keep the text. While the button is disabled, Enter does not send it a second time */}
        <form onSubmit={send} hidden={isRecording} className="flex items-end gap-2 border-t border-tertiary/30 p-4">
            <TextInput label="Votre message" name="text" maxLength={2000} autoComplete="off" className="max-w-none grow"/>
            <Button type="button" appearance="border" icon={faMicrophone} aria-label="Enregistrer un message vocal" onClick={() => setRecording(true)}/>
            <Button type="submit" disabled={isSending} icon={faPaperPlane} aria-label="Envoyer"/>
        </form>
    </>
}
