import express from "express"
import { authenticateMiddleware } from "pizi-server-utils/auth"
import { errorMiddleware } from "pizi-server-utils/errors"
import { logger } from "pizi-server-utils/loggers"
import { reactRouterAppRouter } from "pizi-server-utils/ssr"
import { healthcheckMiddleware, parserMiddleware, secureHeaderMiddleware } from "pizi-server-utils/utils"
import { startDatabase } from "./database"

await startDatabase()

const app = express()
app.set("trust proxy", "loopback")
app.use(healthcheckMiddleware, secureHeaderMiddleware(), parserMiddleware(), authenticateMiddleware)
app.use(await reactRouterAppRouter(`${import.meta.dirname}/web`))
app.use(errorMiddleware)
app.listen(process.env.PORT, () => logger.info(`server started on ${process.env.SERVER_URL}`))
