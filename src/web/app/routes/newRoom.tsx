import { useState, type SubmitEvent } from "react"
import { useNavigate, useSearchParams } from "react-router"
import { Button, CheckBox, SelectInput, TextInput } from "pizi-react"
import { RoomHeader } from "../RoomHeader"
import { ask } from "../socket.client"
import { useChat } from "../useChat"

export default function NewRoom() {
    const { appIds } = useChat()
    const [params] = useSearchParams()
    const appId = params.get("app") ?? appIds[0]
    return <>
        <RoomHeader title="Nouveau salon" appId={appId}/>
        {/* Another app starts again: it has other members */}
        <NewRoomForm key={appId} appId={appId}/>
    </>
}

function NewRoomForm({ appId }: { appId: string }) {
    const { myId, members } = useChat()
    const [isPrivate, setPrivate] = useState(false)
    const [memberIds, setMemberIds] = useState<string[]>([])
    const navigate = useNavigate()

    async function create(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault()
        const name = new FormData(event.currentTarget).get("name")
        const id = await ask("createRoom", { appId, name, memberIds: isPrivate ? memberIds : undefined })
        if(id) navigate(`../rooms/${id}`)
    }

    return <form onSubmit={create} className="flex max-w-80 flex-col gap-4 p-4">
        <TextInput label="Nom" name="name" required maxLength={50} autoComplete="off"/>
        <CheckBox label="Privé" checked={isPrivate} onCheckedChange={setPrivate}/>
        {isPrivate && <SelectInput label="Invités" multiple searchable searchLabel="Chercher" emptyLabel="Personne" placeholder="Personne"
            value={memberIds} onValueChange={setMemberIds}
            options={members.filter(({ id, appIds }) => id !== myId && appIds.includes(appId)).map(({ id, username }) => ({ value: id, label: username }))}/>}
        <Button type="submit">Créer</Button>
    </form>
}
