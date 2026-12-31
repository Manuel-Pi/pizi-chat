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
