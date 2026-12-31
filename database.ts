import { mongoService } from "pizi-server-utils/data"

export async function startDatabase() {
    await mongoService.start()
    // start() does not throw, it only logs the error
    if(mongoService.getStatus() !== "running") throw new Error("no database")
    await mongoService.db!.collection("Messages").createIndex({ roomId: 1, sentAt: -1 })
}
