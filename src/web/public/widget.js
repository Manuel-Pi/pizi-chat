// The button of the chat, for the other apps:
// <script src="https://chat.example.com/widget.js" defer></script>
// <pizi-chat></pizi-chat>
{
    const chat = new URL(document.currentScript.src).origin
    // Each app has its own rooms: "wars" for wars.example.com
    const [appId] = location.hostname.split(".")
    // Not a <style>: the security headers of the app could refuse it
    const style = new CSSStyleSheet()
    // The CSS of the app wins over ":host": it can put the button in a bar, and change its --size
    style.replaceSync(`
        :host { --size: 56px; display: block; position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; width: var(--size); height: var(--size); }
        button { position: relative; display: grid; place-items: center; width: 100%; height: 100%; padding: 0; border: 0; border-radius: 50%; background: peru; color: #111; box-shadow: 0 2px 8px #0008; cursor: pointer; }
        button:focus-visible { outline: 3px solid #111; outline-offset: -6px; }
        svg { width: 50%; fill: currentColor; }
        path:last-child { stroke: currentColor; stroke-width: 56; stroke-linecap: round; }
        :not(:popover-open) + button path:last-child, :popover-open + button :is(path:first-child, span), span:empty { display: none; }
        span { position: absolute; right: -4px; top: -4px; min-width: 22px; padding: 0 5px; box-sizing: border-box; border-radius: 11px; background: #ec7063; font: bold 13px/22px sans-serif; }
        iframe { inset: auto 16px auto auto; box-sizing: border-box; width: min(360px, 100vw - 32px); height: min(520px, 100dvh - 100px); padding: 0; border: 1px solid peru; border-radius: 12px; background: #111; box-shadow: 0 2px 16px #0008; }
    `)

    customElements.define("pizi-chat", class extends HTMLElement {
        constructor() {
            super()
            const root = this.attachShadow({ mode: "open" })
            root.adoptedStyleSheets = [style]
            root.innerHTML = `
                <iframe id="window" popover="manual" title="Chat" allow="microphone"></iframe>
                <button type="button" popovertarget="window" aria-label="Chat">
                    <svg viewBox="0 0 512 512">
                        <path d="M256 0C115 0 0 108 0 240c0 54 19 104 51 145L0 512l152-53c32 14 67 21 104 21 141 0 256-107 256-240S397 0 256 0z"/>
                        <path d="M112 112 400 400M400 112 112 400"/>
                    </svg>
                    <span></span>
                </button>`
            const frame = this.frame = root.querySelector("iframe")
            frame.addEventListener("beforetoggle", () => {
                this.load()
                // Above the button, or under it if it is in a bar at the top
                const { top, bottom } = this.getBoundingClientRect()
                const isLow = top > innerHeight / 2
                frame.style.top = isLow ? "" : `${bottom + 12}px`
                frame.style.bottom = isLow ? `${innerHeight - top + 12}px` : ""
            })
            frame.addEventListener("toggle", ({ newState }) => { if(newState === "open") frame.focus() })
            this.ready = new Promise(resolve => { this.setReady = resolve })
        }
        connectedCallback() {
            addEventListener("message", this)
            // The page of the app never waits for the chat
            if(document.readyState === "complete") this.load()
            else addEventListener("load", () => this.load(), { once: true })
        }
        disconnectedCallback() { removeEventListener("message", this) }
        load() { this.frame.src ||= `${chat}/apps/${appId}` }
        /** From chat.tsx */
        handleEvent({ source, data }) {
            if(source !== this.frame.contentWindow || typeof data?.unread !== "number") return
            this.setReady()
            this.shadowRoot.querySelector("span").textContent = data.unread > 99 ? "99+" : data.unread || ""
            this.shadowRoot.querySelector("button").ariaLabel = data.unread ? `Chat, ${data.unread} non lus` : "Chat"
        }

        // For piziChatApi: chat.tsx answers, once the user is connected
        async ask(question) {
            this.load()
            await this.ready
            const { port1, port2 } = new MessageChannel()
            const answer = new Promise(resolve => { port1.onmessage = ({ data }) => resolve(data) })
            this.frame.contentWindow.postMessage(question, chat, [port2])
            const roomId = await answer
            port1.close()
            if(!roomId) throw new Error("pizi-chat: refused")
            return roomId
        }
        createRoom(room) { return this.ask({ createRoom: room }) }
        openRoom(roomId) {
            this.frame.togglePopover(true)
            return this.ask({ openRoom: roomId })
        }
    })
}
