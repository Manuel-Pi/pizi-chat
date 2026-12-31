import type { HTMLAttributes } from "react"

declare module "react" {
    namespace JSX {
        interface IntrinsicElements { "pizi-chat": HTMLAttributes<HTMLElement> }
    }
}

export interface PiziChatProps extends HTMLAttributes<HTMLElement> {
    /** The address of the chat: https://chat.example.com */
    url: string
}

/** The button of the chat, for the other apps. Its code stays on the server of the chat: an app never has an old version */
export const PiziChat = ({ url, ...props }: PiziChatProps) => <>
    <script async src={`${url}/widget.js`}/>
    <pizi-chat {...props}/>
</>

export interface NewRoom {
    name: string
    /** The ids of the accounts who can see it, with the connected user. Without them, the room is public */
    memberIds?: string[]
    /** To find it again: with the same id, there is no second room. Lowercase letters, digits and "-" */
    id?: string
}

/** See widget.js */
interface ChatElement extends HTMLElement {
    createRoom(room: NewRoom): Promise<string>
    openRoom(roomId: string): Promise<string>
}

async function getChat() {
    const chat = document.querySelector<ChatElement>("pizi-chat")
    if(!chat) throw new Error("piziChatApi needs <PiziChat/> in the page")
    await customElements.whenDefined("pizi-chat")
    return chat
}

/** Acts for the connected user, in the rooms of this app. Waits if nobody is connected yet */
export const piziChatApi = {
    /** Returns the id for openRoom() */
    createRoom: async (room: NewRoom) => (await getChat()).createRoom(room),
    /** Opens the window of the chat on this room */
    openRoom: async (roomId: string) => { await (await getChat()).openRoom(roomId) }
}
