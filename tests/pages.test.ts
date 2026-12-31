import { afterAll, beforeAll, expect, test } from "bun:test"
import { Member } from "../src/members/members"
import { Message, MessageDbAdapter } from "../src/messages/messages"
import { createRoom, openConversation } from "../src/rooms/rooms"
import { getCookie } from "./getCookie"

/** Nothing listens there: the one of the developer would refuse the sessions of these users */
const loginServerUrl = "http://localhost:1"
const [ada, bob] = ["Ada", "Bob"].map(username => new Member({ username, appIds: [] }))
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
    server = Bun.spawn(["bun", "src/server.ts"], {
        env: { ...process.env, NODE_ENV: "production", LOG_LEVEL: "error", PORT: String(port), SERVER_URL: serverUrl, OAUTH_SERVER_URL: loginServerUrl, OAUTH_REDIRECT_URIS: JSON.stringify([`${serverUrl}/auth/authorizeCallback`]) },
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

/** For a room where the user is not yet */
async function enter(view: Bun.WebView, link: string) {
    await view.click(link, { timeout: 3000 })
    await view.click(link, { timeout: 3000 })
}

/** Opens the window that asks if the user is sure, then says yes */
async function confirm(view: Bun.WebView, name: string) {
    await view.click(`header [aria-label='${name}']`, { timeout: 3000 })
    await view.click("[role=dialog] footer button:last-child", { timeout: 3000 })
}

/** Opens this page without a session, until the login server */
async function getLoginUrl(dest: "document" | "iframe") {
    let url = new URL(`${serverUrl}/apps/wars`)
    while(url.port === String(port)) {
        const { headers } = await fetch(url, { redirect: "manual", headers: { "sec-fetch-dest": dest } })
        url = new URL(headers.get("location")!, url)
    }
    return url
}

test("someone who is not connected goes to the login server, which shows nothing in an iframe", async () => {
    const url = await getLoginUrl("document")
    expect(url.origin).toBe(loginServerUrl)
    expect(url.searchParams.has("prompt")).toBe(false)
    expect((await getLoginUrl("iframe")).searchParams.get("prompt")).toBe("none")
    // Without a page to come back to, it must not invent one
    const { headers } = await fetch(`${serverUrl}/auth/login`, { redirect: "manual", headers: { "sec-fetch-dest": "iframe" } })
    expect(headers.get("location")).toBe("/auth/login?prompt=none")
})

test("shows a login button if the login server did not know the user, without asking again", async () => {
    const response = await fetch(`http://localhost:${port}/rooms/chat:everyone?error=login_required`, { redirect: "manual" })
    expect(response.status).toBe(401)
    const page = await response.text()
    expect(page).toContain('href="/auth/login?returnTo=%2Frooms%2Fchat%3Aeveryone"')
    expect(page).not.toContain("Général")
})

test("a tab where the user comes back goes to the login server if the session is closed", async () => {
    const view = await open(new Member({ username: "Eve", appIds: [] }), "/")
    await waitForText(view, "1En ligne", "main")
    const comeBack = () => view.evaluate(`(document.dispatchEvent(new Event("visibilitychange")), 0)`)
    await comeBack()
    await Bun.sleep(500)
    expect(await view.evaluate("location.pathname")).toBe("/")

    await view.cdp("Network.clearBrowserCookies")
    await comeBack()
    // Nothing listens on the login server
    await waitFor(view, "location.protocol === 'chrome-error:'")
}, 30_000)

test("two members talk to each other", async () => {
    const adaView = await open(ada, "/rooms/chat:everyone")
    const bobView = await open(bob, "/")
    await waitForText(bobView, "Général1 en ligne", "nav")

    await send(adaView, "Bonjour <b>Bob</b>")
    await waitForText(adaView, "Bonjour <b>Bob</b>", "[role=log]")
    await waitFor(adaView, "document.querySelector('[name=text]').value === ''")

    // Bob is not in this room yet: nothing is counted, and he must click twice
    const link = "nav a[href='/rooms/chat:everyone']"
    await bobView.click(link, { timeout: 3000 })
    await Bun.sleep(300)
    expect(await bobView.evaluate("location.pathname")).toBe("/")
    expect(await bobView.evaluate("document.querySelector('nav').textContent")).not.toContain("non lus")
    await bobView.click(link, { timeout: 3000 })
    await waitForText(bobView, "Bonjour <b>Bob</b>", "[role=log]")
    await waitForText(adaView, "Bob a rejoint le salon", "[role=log]")
    await waitForText(adaView, "Général2 en ligne", "nav")
    await send(bobView, "Salut")
    await waitForText(adaView, "Salut", "[role=log]")

    // A conversation: Ada sees it come, even if its message is faster than her list, and it is still there after a reload
    await adaView.evaluate(`(globalThis.fetch = (fetch => async (...args) => {
        const answer = await fetch(...args)
        await new Promise(resolve => setTimeout(resolve, 1000))
        return answer
    })(fetch), 0)`)
    await bobView.click("[aria-label=Membres]", { timeout: 3000 })
    await waitForText(bobView, "Adaen ligneBob (moi)en ligne", "[role=menu]")
    // He has just sent a message: the empty field is not an error
    expect(await bobView.evaluate("document.querySelector('[name=text]').ariaInvalid")).toBeNull()
    await bobView.click("[role=menuitem]", { timeout: 3000 })
    await waitForText(bobView, "Ada", "h1")
    await send(bobView, "En privé")
    await waitForText(adaView, "1 non lus", "nav")
    await adaView.navigate(`http://ada.pizi.localhost:${port}/`)
    await waitForText(adaView, "1 non lus", "nav")
    // She is already in this room: one click
    await adaView.click(link, { timeout: 3000 })
    await waitForText(adaView, "Général", "h1")

    await confirm(adaView, "Quitter le salon")
    await waitFor(adaView, "location.pathname === '/'")
    await bobView.click(link, { timeout: 3000 })
    await waitForText(bobView, "Ada a quitté le salon", "[role=log]")
    await waitForText(bobView, "Général1 en ligne", "nav")
}, 30_000)

test("a voice message can be recorded, then heard by the others", async () => {
    const adaView = await open(ada, "/rooms/chat:everyone")
    const bobView = await open(bob, "/rooms/chat:everyone")
    await adaView.click("[aria-label='Enregistrer un message vocal']", { timeout: 3000 })
    await waitForText(adaView, "0:01", "[role=timer]")
    await adaView.click("[aria-label='Envoyer le message vocal']", { timeout: 3000 })
    // The form comes back
    await waitFor(adaView, "!document.querySelector('[role=timer]')")
    // Not 1: the microphone can start a little after the timer
    await waitFor(bobView, "document.querySelector('audio')?.duration > 0.5")

    const path = await bobView.evaluate("document.querySelector('audio').getAttribute('src')")
    const get = (headers: HeadersInit) => fetch(`http://localhost:${port}${path}`, { headers })
    expect((await get({})).status).toBe(401)
    const sound = await get({ cookie: getCookie(bob) }).then(response => response.bytes())
    // Safari asks this first
    const part = await get({ cookie: getCookie(bob), range: "bytes=0-1" })
    expect([part.status, part.headers.get("content-range")]).toEqual([206, `bytes 0-1/${sound.length}`])
    expect(await part.bytes()).toEqual(sound.slice(0, 2))
}, 30_000)

test("in another app, the button counts the messages while its window is closed", async () => {
    using app = Bun.serve({ port: 0, fetch: () => new Response(`<!doctype html><script src="http://kim.pizi.localhost:${port}/widget.js" defer></script><pizi-chat style="position: static"></pizi-chat>`, { headers: { "content-type": "text/html" } }) })
    const bobView = await open(bob, "/apps/wars/rooms/wars:everyone")
    const kimView = await open(new Member({ username: "Kim", appIds: [] }), "/error")

    const inWidget = (selector: string) => `document.querySelector("pizi-chat").shadowRoot.querySelector("${selector}")`
    const count = `${inWidget("span")}.textContent`
    const click = () => kimView.evaluate(`(${inWidget("button")}.click(), 0)`)
    await kimView.navigate(`http://wars.pizi.localhost:${app.port}/`)
    await waitFor(kimView, `performance.getEntriesByType("resource").some(({ initiatorType }) => initiatorType === "iframe")`)
    // The page of the app does not wait for the chat
    expect(await kimView.evaluate(`performance.getEntriesByType("resource").find(({ initiatorType }) => initiatorType === "iframe").startTime >= performance.getEntriesByType("navigation")[0].loadEventStart`)).toBe(true)
    // In a bar, it keeps its size
    expect(await kimView.evaluate(`document.querySelector("pizi-chat").offsetWidth`)).toBe(56)
    await kimView.evaluate(`(${inWidget("iframe")}.src += "/rooms/wars:everyone", 0)`)
    await click()
    await waitForText(bobView, "Kim a rejoint le salon", "[role=log]")

    // Closed, but the room is still open inside: nobody has read this message
    await click()
    await send(bobView, "Tu es là ?")
    await waitFor(kimView, `${count} === "1"`)
    await Bun.sleep(300)
    expect(await kimView.evaluate(count)).toBe("1")
    await click()
    await waitFor(kimView, `${count} === ""`)
}, 30_000)

test("the address of the chat shows all the apps of the member, who can create a room in one of them", async () => {
    const adaView = await open(ada, "/apps/wars")
    await waitForText(adaView, "Général", "nav")
    expect(await adaView.evaluate("document.querySelectorAll('nav').length")).toBe(1)
    const bobView = await open(bob, "/")
    await waitForText(bobView, "wars", "aside")
    await bobView.click("a[href='/rooms/new?app=wars']", { timeout: 3000 })
    await bobView.click("[name=name]", { timeout: 3000 })
    await bobView.type("Stratégie")
    await bobView.press("Enter")
    await waitForText(bobView, "Stratégie", "h1")

    await waitForText(adaView, "Stratégie", "nav")
    await enter(adaView, "nav li:last-child a")
    await waitForText(adaView, "Stratégie", "h1")
    // Still in the app
    expect(await adaView.evaluate("location.pathname")).toStartWith("/apps/wars/rooms/")

    // Only its creator can delete it, and nobody stays on its page
    await waitForText(bobView, "Ada a rejoint le salon", "[role=log]")
    expect(await adaView.evaluate("document.querySelector(\"[aria-label='Supprimer le salon']\")")).toBeNull()
    await confirm(bobView, "Supprimer le salon")
    await waitForText(adaView, "Ce salon a été supprimé.")
    await waitFor(adaView, "location.pathname === '/apps/wars' && !document.querySelector('nav').textContent.includes('Stratégie')")
    await waitFor(bobView, "location.pathname === '/'")
}, 30_000)

test("an app creates and opens its rooms with piziChatApi, but not the ones of another app", async () => {
    const { outputs: [script] } = await Bun.build({ entrypoints: ["./src/widget/PiziChat.tsx"], target: "browser" })
    const chatUrl = `http://zoe.pizi.localhost:${port}`
    using app = Bun.serve({ port: 0, fetch: ({ url }) => url.endsWith(".js") ? new Response(script) : new Response(`<!doctype html>
        <script src="${chatUrl}/widget.js" defer></script><pizi-chat></pizi-chat>
        <script type="module">
            import { piziChatApi } from "/api.js"
            globalThis.api = piziChatApi
            if(location.hostname.startsWith("demo")) document.querySelector("pizi-chat").frame.src = "${chatUrl}/apps/wars"
        </script>`, { headers: { "content-type": "text/html" } }) })
    const bobView = await open(bob, "/apps/wars")
    const zoeView = await open(new Member({ username: "Zoe", appIds: [] }), "/error")
    await zoeView.navigate(`http://wars.pizi.localhost:${app.port}/`)
    const roomId = await zoeView.evaluate(`api.createRoom(${JSON.stringify({ id: "partie-12", name: "Partie 12", memberIds: [bob.id] })})`)
    await waitForText(bobView, "Partie 12", "nav")

    const count = `Number(document.querySelector("pizi-chat").shadowRoot.querySelector("span").textContent)`
    const before = await zoeView.evaluate(count) as number
    await bobView.click(`nav a[href$='${roomId}']`, { timeout: 3000 })
    await send(bobView, "Prête ?")
    await waitFor(zoeView, `${count} === ${before + 1}`)
    await zoeView.evaluate(`api.openRoom("${roomId}")`)
    // She has read it: the window is open on this room
    await waitFor(zoeView, `${count} === ${before}`)

    await zoeView.navigate(`http://demo.pizi.localhost:${app.port}/`)
    expect(await zoeView.evaluate(`Promise.race([api.createRoom({ name: "Pirate" }), new Promise(resolve => setTimeout(resolve, 2000, "no answer"))])`)).toBe("no answer")
}, 30_000)

test("the home only counts what the member can see, and an app does not have it", async () => {
    const [lea, max] = ["Lea", "Max"].map(username => new Member({ username, appIds: ["chat"] }))
    const leaView = await open(lea, "/")
    const maxView = await open(max, "/")
    const secret = await createRoom(max, { appId: "chat", name: "Secret", memberIds: [ada.id] })
    for(let n = 0; n < 40; n++) await MessageDbAdapter.save(new Message({ roomId: secret.id, authorId: ada.id, text: "Chut" }))
    const conversation = await openConversation(max.id, "chat", lea.id)
    await MessageDbAdapter.save(new Message({ roomId: conversation.id, authorId: max.id, text: "Coucou" }))

    const read = (view: Bun.WebView) => view.evaluate(`({ rooms: document.querySelector("ol").textContent, today: Number(document.querySelector("[type=range]").ariaValueText.split(" : ")[1]) })`) as Promise<{ rooms: string, today: number }>
    await maxView.reload()
    await waitForText(maxView, "Secret40 messages", "ol")
    await leaView.reload()
    await waitForText(leaView, "Max1 messages", "ol")
    const [forMax, forLea] = [await read(maxView), await read(leaView)]
    expect(forLea.rooms).not.toContain("Secret")
    expect(forLea.today).toBe(forMax.today - 40)

    // The bar, then the number that opens the room with the new message
    await waitForText(leaView, "pizi-chat", "header")
    await waitForText(leaView, "Lea", "header")
    await waitForText(leaView, "1Messages non lus", ".grid > a")
    await leaView.click(".grid > a", { timeout: 3000 })
    await waitForText(leaView, "Coucou", "[role=log]")

    await leaView.navigate(`http://lea.pizi.localhost:${port}/apps/wars`)
    await waitForText(leaView, "Choisissez un salon.", "main")
    expect(await leaView.evaluate("document.querySelector('header, ol')")).toBeNull()
}, 30_000)

test("a wrong address gives a 404, and not the messages", async () => {
    expect((await fetch(`http://localhost:${port}/rooms/unknown`, { headers: { cookie: getCookie(ada) } })).status).toBe(404)
})
