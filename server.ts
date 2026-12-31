import { createServer } from "node:http"
import express from "express"
import { authenticateMiddleware, loginRouter } from "pizi-server-utils/auth"
import { errorMiddleware } from "pizi-server-utils/errors"
import { logger } from "pizi-server-utils/loggers"
import { reactRouterAppRouter } from "pizi-server-utils/ssr"
import { healthcheckMiddleware, parserMiddleware, secureHeaderMiddleware } from "pizi-server-utils/utils"
import { getApiRouter } from "./apiRouter"
import { audioRoute } from "./audioRoute"
import { startDatabase } from "./database"
import { startRealtime } from "./realtime"

await startDatabase()

const app = express()
const server = createServer(app)
const io = startRealtime(server)
app.set("trust proxy", "loopback")
app.use(healthcheckMiddleware, secureHeaderMiddleware({ frameAncestors: JSON.parse(process.env.FRAME_ANCESTORS ?? "[]") }))
// Before authenticateMiddleware: the key of an app is not a user
app.use("/api", getApiRouter(io))
app.use(parserMiddleware(), authenticateMiddleware)
app.get("/auth/login", (req, res, next) => {
    // pizi-auth-server refuses to show its login page in an iframe
    if(req.headers["sec-fetch-dest"] !== "iframe" || req.query.prompt) return next()
    res.redirect(`/auth/login?${new URLSearchParams({ ...req.query as {}, prompt: "none" })}`)
})
app.use("/auth", loginRouter)
app.get("/audio/:id", audioRoute)
// The only file for the pages of the other apps
app.get("/widget.js", (req, res, next) => {
    res.set({
        // Not "same-site": for Safari, the subdomains of localhost are different sites
        "Cross-Origin-Resource-Policy": "cross-origin",
        // The browser keeps it, but asks each time if it has changed
        "Cache-Control": "no-cache"
    })
    next()
})
app.use(await reactRouterAppRouter(`${import.meta.dirname}/web`))
app.use(errorMiddleware)
server.listen(process.env.PORT, () => logger.info(`server started on ${process.env.SERVER_URL}`))
