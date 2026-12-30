import { afterAll, beforeAll, expect, test } from "bun:test"
import { Member } from "../members"
import { getCookie } from "./getCookie"

const [ada, bob] = ["Ada", "Bob"].map(username => new Member({ username }))
let port: number
let serverUrl: string
let server: Bun.Subprocess
const views: Bun.WebView[] = []

function getFreePort() {
    using socket = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } })
    return socket.port
}

beforeAll(async () => {
    port = getFreePort()
    serverUrl = `http://chat.pizi.localhost:${port}`
    server = Bun.spawn(["bun", "server.ts"], {
        env: { ...process.env, NODE_ENV: "production", LOG_LEVEL: "error", PORT: String(port), SERVER_URL: serverUrl },
        stdout: "inherit",
        stderr: "inherit"
    })
    while(!await fetch(`http://localhost:${port}/healthz`).then(({ ok }) => ok, () => false)) {
        if(server.exitCode !== null) throw new Error("the server stopped")
        await Bun.sleep(100)
    }
}, 20_000)

afterAll(() => {
    for(const view of views) view.close()
    server?.kill()
})

/** A browser where this user is connected, and comes for the first time. Each one has its own address, so its own cookies */
async function open(member: Member, path: string) {
    const url = `http://${member.username.toLowerCase()}.pizi.localhost:${port}`
    // "url: false": never the Chrome of the developer. Its microphone is a fake one, which beeps
    const view = new Bun.WebView({ backend: { type: "chrome", url: false, argv: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } })
    views.push(view)
    await view.navigate(`${url}/error`)
    const [name, value] = getCookie(member).split("=")
    await view.cdp("Network.setCookie", { name, value, url, path: "/", secure: true, httpOnly: true })
    await view.navigate(url + path)
    return view
}

/** Waits until this is true in the page */
async function waitFor(view: Bun.WebView, expression: string) {
    for(const end = Date.now() + 5000; Date.now() < end; await Bun.sleep(50)) {
        // It fails while the browser goes to another page
        if(await view.evaluate(`!!(${expression})`).catch(() => false)) return
    }
    throw new Error(`never came: ${expression}\n${view.url}\n${await view.evaluate("document.body.innerText")}`)
}

const waitForText = (view: Bun.WebView, text: string, selector = "body") =>
    waitFor(view, `document.querySelector(${JSON.stringify(selector)})?.textContent.includes(${JSON.stringify(text)})`)

async function send(view: Bun.WebView, text: string) {
    await view.click("[name=text]", { timeout: 3000 })
    await view.type(text)
    await view.press("Enter")
}

/** Opens this page without a session, until the login server */
async function getLoginUrl(dest: "document" | "iframe") {
    let url = new URL(`${serverUrl}/rooms/everyone`)
    while(url.port === String(port)) {
        const { headers } = await fetch(url, { redirect: "manual", headers: { "sec-fetch-dest": dest } })
        url = new URL(headers.get("location")!, url)
    }
    return url
}

test("someone who is not connected goes to the login server, which shows nothing in an iframe", async () => {
    const url = await getLoginUrl("document")
    expect(url.origin).toBe(process.env.OAUTH_SERVER_URL)
    expect(url.searchParams.has("prompt")).toBe(false)
    expect((await getLoginUrl("iframe")).searchParams.get("prompt")).toBe("none")
})

test("a login that starts on another address continues on the right one, where its cookie is needed", async () => {
    const path = "/auth/login?returnTo=%2Frooms%2Feveryone"
    const { headers } = await fetch(`http://localhost:${port}${path}`, { redirect: "manual" })
    expect(headers.get("location")).toBe(serverUrl + path)
    expect(headers.has("set-cookie")).toBe(false)
})

test("shows a login button if the login server did not know the user, without asking again", async () => {
    const response = await fetch(`http://localhost:${port}/rooms/everyone?error=login_required`, { redirect: "manual" })
    expect(response.status).toBe(401)
    const page = await response.text()
    expect(page).toContain('href="/auth/login?returnTo=%2Frooms%2Feveryone"')
    expect(page).not.toContain("Tout le monde")
})

test("two members talk to each other", async () => {
    const adaView = await open(ada, "/rooms/everyone")
    const bobView = await open(bob, "/")
    // Bob is new: his name comes by itself
    await waitForText(adaView, "Boben ligne", "aside")

    await send(adaView, "Bonjour <b>Bob</b>")
    await waitForText(adaView, "Bonjour <b>Bob</b>", "[role=log]")
    await waitFor(adaView, "document.querySelector('[name=text]').value === ''")
    await waitForText(bobView, "1 non lus", "nav")

    await bobView.click("nav a[href='/rooms/everyone']", { timeout: 3000 })
    await waitForText(bobView, "Bonjour <b>Bob</b>", "[role=log]")
    await send(bobView, "Salut")
    await waitForText(adaView, "Salut", "[role=log]")

    // A conversation: Ada sees it come, and it is still there after a reload
    await bobView.click("section li button", { timeout: 3000 })
    await waitForText(bobView, "Ada", "h1")
    await send(bobView, "En privé")
    await waitForText(adaView, "1 non lus", "nav")
    await adaView.navigate(`http://ada.pizi.localhost:${port}/`)
    await waitForText(adaView, "1 non lus", "nav")
}, 30_000)

test("a voice message can be recorded, then heard by the others", async () => {
    const adaView = await open(ada, "/rooms/everyone")
    const bobView = await open(bob, "/rooms/everyone")
    await adaView.click("[aria-label='Enregistrer un message vocal']", { timeout: 3000 })
    await waitForText(adaView, "0:01", "[role=timer]")
    await adaView.click("[aria-label='Envoyer le message vocal']", { timeout: 3000 })
    // The form comes back
    await waitFor(adaView, "!document.querySelector('[role=timer]')")
    await waitFor(bobView, "document.querySelector('audio')?.duration >= 1")

    const path = await bobView.evaluate("document.querySelector('audio').getAttribute('src')")
    const get = (headers: HeadersInit) => fetch(`http://localhost:${port}${path}`, { headers })
    expect((await get({})).status).toBe(401)
    const sound = await get({ cookie: getCookie(bob) }).then(response => response.bytes())
    // Safari asks this first
    const part = await get({ cookie: getCookie(bob), range: "bytes=0-1" })
    expect([part.status, part.headers.get("content-range")]).toEqual([206, `bytes 0-1/${sound.length}`])
    expect(await part.bytes()).toEqual(sound.slice(0, 2))
}, 30_000)

test("a wrong address gives a 404, and not the messages", async () => {
    expect((await fetch(`http://localhost:${port}/rooms/unknown`, { headers: { cookie: getCookie(ada) } })).status).toBe(404)
})
