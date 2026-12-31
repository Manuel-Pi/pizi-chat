import { afterAll, beforeAll } from "bun:test"
import { MongoMemoryReplSet } from "mongodb-memory-server"
import { mongoService } from "pizi-server-utils/data"
import { startDatabase } from "../src/database/database"

let mongo: MongoMemoryReplSet

// One database for all the tests, never the one of the developer
beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
    process.env.MONGO_URL = mongo.getUri()
    await startDatabase()
}, 60_000)

afterAll(async () => {
    await mongoService.stop()
    await mongo?.stop()
})
