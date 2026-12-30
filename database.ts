import { mongoService } from "pizi-server-utils/data"
import { Room, RoomDbAdapter } from "./rooms"

/** What the chat needs is written at each start: nothing changes if it is already there */
export async function startDatabase() {
    await mongoService.start()
    // start() does not throw, it only logs the error
    if(mongoService.getStatus() !== "running") throw new Error("no database")
    await mongoService.db!.collection("Messages").createIndex({ roomId: 1, sentAt: -1 })
    await RoomDbAdapter.save(new Room({ id: "everyone", name: "Tout le monde" }))
}
