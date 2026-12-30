import { Fragment, useEffect, useState, type SubmitEvent } from "react"
import { data, useLoaderData, type LoaderFunctionArgs } from "react-router"
import { faMicrophone } from "@fortawesome/free-solid-svg-icons/faMicrophone"
import { faPaperPlane } from "@fortawesome/free-solid-svg-icons/faPaperPlane"
import { HttpErrors } from "pizi-server-utils/errors"
import { Button, TextInput } from "pizi-react"
import { findMessages, toMessageView } from "../../../messages"
import { AudioRecorder } from "../AudioRecorder"
import { memberContext } from "../member.server"
import { RoomHeader } from "../RoomHeader"
import { ask, socket } from "../socket.client"
import { Time } from "../Time"
import { useChat } from "../useChat"

export async function loader({ context, params }: LoaderFunctionArgs) {
    const messages = await findMessages(context.get(memberContext).id, params.id!).catch(e => {
        throw e instanceof HttpErrors.NotFound ? data(null, { status: 404 }) : e
    })
    return { roomId: params.id!, messages: messages.map(toMessageView) }
}

export default function RoomPage() {
    const { roomId, messages: loaded } = useLoaderData<typeof loader>()
    const { myId, members, rooms, received } = useChat()
    // A message can be in both lists
    const messages = [...new Map([...loaded, ...received.filter(message => message.roomId === roomId)].map(message => [message.id, message])).values()]
        .sort((a, b) => a.sentAt - b.sentAt)
    const lastId = messages.at(-1)?.id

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
        <RoomHeader title={rooms.find(({ id }) => id === roomId)?.title ?? ""}/>
        {/* Reversed: the browser stays at the bottom by itself when a message comes */}
        <div className="flex min-h-0 grow flex-col-reverse overflow-y-auto p-4" tabIndex={0}>
            <div role="log" aria-label="Messages" className="flex flex-col gap-3">
                {messages.map(({ id, authorId, text, sentAt }) => {
                    const isMine = authorId === myId
                    return <article key={id} className={`flex max-w-[80%] flex-col ${isMine ? "items-end self-end" : "items-start self-start"}`}>
                        <span className="text-sm text-muted">{isMine ? "Moi" : members.find(member => member.id === authorId)?.username ?? "?"} · <Time value={sentAt}/></span>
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
        setSending(true)
        // If it failed, the text stays there
        if(await ask("send", { roomId, content: new FormData(form).get("text") })) form.reset()
        setSending(false)
    }

    return <>
        {isRecording && <AudioRecorder roomId={roomId} onEnd={() => setRecording(false)}/>}
        {/* Hidden, to keep the text. While the button is disabled, Enter does not send it a second time */}
        <form onSubmit={send} hidden={isRecording} className="flex items-end gap-2 border-t border-tertiary/30 p-4">
            <TextInput label="Votre message" name="text" required maxLength={2000} autoComplete="off" className="max-w-none grow"/>
            <Button type="button" appearance="border" icon={faMicrophone} aria-label="Enregistrer un message vocal" onClick={() => setRecording(true)}/>
            <Button type="submit" disabled={isSending} icon={faPaperPlane} aria-label="Envoyer"/>
        </form>
    </>
}
