import type { ReactNode } from "react"
import { useNavigate } from "react-router"
import { faRightFromBracket } from "@fortawesome/free-solid-svg-icons/faRightFromBracket"
import { faTrash } from "@fortawesome/free-solid-svg-icons/faTrash"
import { faUsers } from "@fortawesome/free-solid-svg-icons/faUsers"
import { Button, Menu, MenuItem, Modal, ModalClose, type IconType } from "pizi-react"
import { OnlineDot } from "./OnlineDot"
import { ask } from "./socket.client"
import { useChat, type ChatContext } from "./useChat"

/** Who is in the room, and how to leave it or delete it */
export function RoomActions({ room: { id: roomId, appId, isPrivate, isMine, memberIds } }: { room: ChatContext["rooms"][number] }) {
    const { myId, members, online } = useChat()
    const navigate = useNavigate()

    async function openConversation(memberId: string) {
        const id = await ask("openConversation", { appId, memberId })
        if(id) navigate(`../rooms/${id}`)
    }

    // After "leave" and "delete", chat.tsx goes back to the list, in all the pages that show this room
    return <>
        <Menu trigger={<Button appearance="simple" icon={faUsers} aria-label="Membres"/>}>
            {members.filter(({ id }) => memberIds.includes(id)).map(({ id, username }) => {
                const isOnline = Boolean(online[appId]?.includes(id))
                return <MenuItem key={id} disabled={id === myId} onClick={() => openConversation(id)}>
                    <OnlineDot isOnline={isOnline}/>
                    <span className="max-w-60 truncate">{username}{id === myId && " (moi)"}</span>
                    {isOnline && <span className="sr-only">en ligne</span>}
                </MenuItem>
            })}
        </Menu>
        <ConfirmButton name="Quitter le salon" icon={faRightFromBracket} onConfirm={() => ask("leave", roomId)}>
            {!isPrivate ? "Vous pourrez y revenir quand vous voudrez."
                : memberIds.length > 1 ? "Ce salon est privé : vous ne pourrez pas y revenir sans être invité."
                : "Vous êtes le dernier membre : le salon et ses messages seront effacés pour toujours."}
        </ConfirmButton>
        {isMine && <ConfirmButton name="Supprimer le salon" icon={faTrash} onConfirm={() => ask("delete", roomId)}>
            Tous ses messages seront effacés pour toujours, pour tout le monde.
        </ConfirmButton>}
    </>
}

const ConfirmButton = ({ name, icon, children, onConfirm }: { name: string, icon: IconType, children: ReactNode, onConfirm: () => void }) =>
    <Modal title={`${name} ?`} closeLabel="Fermer" trigger={<Button appearance="simple" icon={icon} aria-label={name}/>} actions={<>
        <ModalClose render={<Button appearance="simple">Annuler</Button>}/>
        <ModalClose render={<Button color="error" onClick={onConfirm}>{name}</Button>}/>
    </>}>{children}</Modal>
