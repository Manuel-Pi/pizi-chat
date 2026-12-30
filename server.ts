import express from "express"
import { authenticateMiddleware, loginRouter } from "pizi-server-utils/auth"
import { errorMiddleware } from "pizi-server-utils/errors"
import { logger } from "pizi-server-utils/loggers"
import { reactRouterAppRouter } from "pizi-server-utils/ssr"
import { healthcheckMiddleware, parserMiddleware, secureHeaderMiddleware } from "pizi-server-utils/utils"
import { audioRoute } from "./audioRoute"
import { startDatabase } from "./database"
import { startRealtime } from "./realtime"

await startDatabase()

const app = express()
app.set("trust proxy", "loopback")
app.use(healthcheckMiddleware, secureHeaderMiddleware({ frameAncestors: JSON.parse(process.env.FRAME_ANCESTORS ?? "[]") }), parserMiddleware(), authenticateMiddleware)
app.get("/auth/login", (req, res, next) => {
    // The login ends on SERVER_URL: if it starts on localhost, its cookie stays there and the login fails
    if(req.headers.host !== new URL(process.env.SERVER_URL).host) return res.redirect(new URL(req.originalUrl, process.env.SERVER_URL).href)
    // pizi-auth-server refuses to show its login page in an iframe
    if(req.headers["sec-fetch-dest"] !== "iframe" || req.query.prompt) return next()
    res.redirect(`/auth/login?${new URLSearchParams({ returnTo: String(req.query.returnTo), prompt: "none" })}`)
})
app.use("/auth", loginRouter)
app.get("/audio/:id", audioRoute)
app.use(await reactRouterAppRouter(`${import.meta.dirname}/web`))
app.use(errorMiddleware)
const server = app.listen(process.env.PORT, () => logger.info(`server started on ${process.env.SERVER_URL}`))
startRealtime(server)
