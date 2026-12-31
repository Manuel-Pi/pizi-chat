import { Link } from "react-router"
import { faArrowLeft } from "@fortawesome/free-solid-svg-icons/faArrowLeft"
import { Button } from "pizi-react"
import { useChat } from "./useChat"

/** On a phone, the list of rooms is another page */
export function RoomHeader({ title, appId }: { title: string, appId?: string }) {
    const { appIds } = useChat()
    return <header className="flex items-center gap-2 border-b border-tertiary/30 px-4 py-2 [&_h1]:m-0 [&_h1]:text-2xl">
        <title>{title}</title>
        <Button appearance="simple" icon={faArrowLeft} aria-label="Tous les salons" className="md:hidden" nativeButton={false} render={<Link to=".."/>}/>
        <h1 className="truncate">{title}</h1>
        {appIds.length > 1 && <span className="ml-auto text-muted capitalize">{appId}</span>}
    </header>
}
