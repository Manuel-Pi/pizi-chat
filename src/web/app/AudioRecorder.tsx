import { useEffect, useState } from "react"
import { faPaperPlane } from "@fortawesome/free-solid-svg-icons/faPaperPlane"
import { Button, showAlert } from "pizi-react"
import { ask } from "./socket.client"

const MAX_SECONDS = 120
// The first one can be played everywhere, but some browsers cannot record it
const TYPES = ["audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus"]

async function startRecording() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const recorder = new MediaRecorder(stream, { mimeType: TYPES.find(type => MediaRecorder.isTypeSupported(type)), audioBitsPerSecond: 32_000 })
    // It comes once, at the end
    const sound = new Promise<Blob>(resolve => { recorder.ondataavailable = ({ data }) => resolve(data) })
    // Otherwise the browser still shows that the microphone is on
    recorder.onstop = () => stream.getTracks().forEach(track => track.stop())
    recorder.start()
    return { sound, startedAt: Date.now(), stop: () => { if(recorder.state !== "inactive") recorder.stop() } }
}

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`

// The button that had the focus is hidden
const focus = (element: HTMLElement | null) => element?.focus()

/** Records as soon as it is there */
export function AudioRecorder({ roomId, onEnd }: { roomId: string, onEnd: () => void }) {
    const [recording, setRecording] = useState<Awaited<ReturnType<typeof startRecording>>>()
    const [seconds, setSeconds] = useState(0)
    const [isSending, setSending] = useState(false)

    useEffect(() => {
        const start = startRecording()
        start.then(setRecording, () => {
            showAlert("Le micro n'est pas disponible. Autorisez-le dans votre navigateur.", { color: "error" })
            onEnd()
        })
        // Also if the user goes to another room
        return () => { start.then(({ stop }) => stop(), () => {}) }
    }, [])

    useEffect(() => {
        if(!recording || isSending) return
        const timer = setInterval(() => {
            const seconds = Math.min(MAX_SECONDS, Math.floor((Date.now() - recording.startedAt) / 1000))
            setSeconds(seconds)
            if(seconds === MAX_SECONDS) recording.stop()
        }, 250)
        return () => clearInterval(timer)
    }, [recording, isSending])

    async function send() {
        setSending(true)
        recording!.stop()
        const sound = await recording!.sound
        // If it failed, the sound stays there
        if(await ask("send", { roomId, content: { type: sound.type.split(";")[0], data: sound } }, 30_000)) onEnd()
        else setSending(false)
    }

    return <div role="group" aria-label="Message vocal" tabIndex={-1} ref={focus} className="flex items-center gap-2 border-t border-tertiary/30 p-4">
        <span aria-hidden className="size-3 animate-pulse rounded-full bg-error"/>
        <p role="timer" aria-label="Enregistrement" className="m-0 grow">{formatTime(seconds)} / {formatTime(MAX_SECONDS)}</p>
        <Button type="button" appearance="border" disabled={isSending} onClick={onEnd}>Annuler</Button>
        <Button type="button" disabled={!recording || isSending} icon={faPaperPlane} aria-label="Envoyer le message vocal" onClick={send}/>
    </div>
}
