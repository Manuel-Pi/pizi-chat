import { afterAll, beforeAll, expect, test } from "bun:test"
import { openSession } from "../devLogin"
import { Member, MemberDbAdapter } from "../members"

const [ada, bob] = ["Ada", "Bob"].map(username => new Member({ username }))
let port: number
let server: Bun.Subprocess
const views: Bun.WebView[] = []

function getFreePort() {
    using socket = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } })
    return socket.port
}

beforeAll(async () => {
    port = getFreePort()
    server = Bun.spawn(["node", "dist/server.js"], {
        env: { ...process.env, NODE_ENV: "production", LOG_LEVEL: "error", PORT: String(port), SERVER_URL: `http://localhost:${port}` },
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

/** A browser where this member is connected. Each one has its own address, so its own cookies */
async function open(member: Member, path: string) {
    await MemberDbAdapter.save(member)
    const url = `http://${member.username.toLowerCase()}.pizi.localhost:${port}`
    // "url: false": never the Chrome of the developer
    const view = new Bun.WebView({ backend: { type: "chrome", url: false } })
    views.push(view)
    await view.navigate(`${url}/login`)
    const [name, value] = (await openSession(member.id)).split(";")[0].split("=")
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

test("someone who is not connected only sees the login page", async () => {
    for(const path of ["/", "/rooms/everyone"]) {
        const page = await fetch(`http://localhost:${port}${path}`).then(response => response.text())
        expect(page).toContain("Vous n&#x27;êtes pas connecté.")
        expect(page).not.toContain("Tout le monde")
    }
    // It would let anybody in
    expect((await fetch(`http://localhost:${port}/dev-login?username=ada`)).status).toBe(404)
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

test("a wrong address gives a 404, and not the messages", async () => {
    const cookie = (await openSession(ada.id)).split(";")[0]
    expect((await fetch(`http://localhost:${port}/rooms/unknown`, { headers: { cookie } })).status).toBe(404)
})
