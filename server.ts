import express from "express"
import { authenticateMiddleware, loginRouter } from "pizi-server-utils/auth"
import { errorMiddleware } from "pizi-server-utils/errors"
import { logger } from "pizi-server-utils/loggers"
import { reactRouterAppRouter } from "pizi-server-utils/ssr"
import { healthcheckMiddleware, parserMiddleware, secureHeaderMiddleware } from "pizi-server-utils/utils"
import { startDatabase } from "./database"
import { startRealtime } from "./realtime"

await startDatabase()

const app = express()
app.set("trust proxy", "loopback")
app.use(healthcheckMiddleware, secureHeaderMiddleware({ frameAncestors: JSON.parse(process.env.FRAME_ANCESTORS ?? "[]") }), parserMiddleware(), authenticateMiddleware)
// pizi-auth-server refuses to show its login page in an iframe
app.get("/auth/login", (req, res, next) => {
    if(req.headers["sec-fetch-dest"] !== "iframe" || req.query.prompt) return next()
    res.redirect(`/auth/login?${new URLSearchParams({ returnTo: String(req.query.returnTo), prompt: "none" })}`)
})
app.use("/auth", loginRouter)
app.use(await reactRouterAppRouter(`${import.meta.dirname}/web`))
app.use(errorMiddleware)
const server = app.listen(process.env.PORT, () => logger.info(`server started on ${process.env.SERVER_URL}`))
startRealtime(server)
