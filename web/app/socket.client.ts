import { showAlert } from "pizi-react"
import { io, type Socket } from "socket.io-client"
import type { ServerEvents } from "../../realtime"

export const socket: Socket<ServerEvents, any> = io({ autoConnect: false, transports: ["websocket"] })

/** Returns the id that the server answers, or null after an alert */
export async function ask(event: string, data: unknown): Promise<string | null> {
    const id = await socket.timeout(5000).emitWithAck(event, data).catch(() => null)
    if(!id) showAlert("Ça n'a pas marché. Réessayez.", { color: "error" })
    return id
}
