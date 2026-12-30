// The button of the chat in another app: <script src="https://chat.example.com/widget.js" defer></script>
{
    const chat = new URL(document.currentScript.src).origin
    // A shadow DOM: the styles of the app do not change the button, nor the opposite
    const root = document.body.appendChild(document.createElement("pizi-chat")).attachShadow({ mode: "open" })
    root.innerHTML = `
        <iframe hidden src="${chat}/" title="Chat" allow="microphone"></iframe>
        <button type="button" aria-label="Chat" aria-expanded="false">
            <svg viewBox="0 0 512 512">
                <path d="M512 240c0 132.5-114.6 240-256 240-37.1 0-72.3-7.4-104.1-20.7L33.5 510.1c-9.4 4-20.2 1.7-27.1-5.8S-2 485.8 2.8 476.8l48.8-92.2C19.2 344.3 0 294.3 0 240 0 107.5 114.6 0 256 0S512 107.5 512 240z"/>
                <path d="M112 112 400 400M400 112 112 400"/>
            </svg>
            <span></span>
        </button>`
    const [frame, button, unread] = ["iframe", "button", "span"].map(name => root.querySelector(name))

    // Not a <style>: the security headers of the app could refuse it
    const style = new CSSStyleSheet()
    style.replaceSync(`
        :host { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; }
        button { position: relative; display: grid; place-items: center; width: 56px; height: 56px; margin-left: auto; padding: 0; border: 0; border-radius: 50%; background: peru; color: #111; box-shadow: 0 2px 8px #0008; cursor: pointer; }
        button:focus-visible { outline: 3px solid #111; outline-offset: -6px; }
        svg { width: 28px; fill: currentColor; }
        path:last-child { stroke: currentColor; stroke-width: 56; stroke-linecap: round; }
        [aria-expanded=false] path:last-child, [aria-expanded=true] :is(path:first-child, span), span:empty { display: none; }
        span { position: absolute; right: -4px; top: -4px; min-width: 22px; padding: 0 5px; box-sizing: border-box; border-radius: 11px; background: #ec7063; font: bold 13px/22px sans-serif; }
        iframe:not([hidden]) { display: block; box-sizing: border-box; width: min(360px, 100vw - 32px); height: min(520px, 100dvh - 100px); margin-bottom: 12px; border: 1px solid peru; border-radius: 12px; background: #111; box-shadow: 0 2px 16px #0008; }
    `)
    root.adoptedStyleSheets = [style]

    button.addEventListener("click", () => {
        frame.hidden = !frame.hidden
        button.ariaExpanded = String(!frame.hidden)
        if(!frame.hidden) frame.focus()
    })
    // From chat.tsx
    addEventListener("message", ({ source, data }) => {
        if(source !== frame.contentWindow || typeof data?.unread !== "number") return
        unread.textContent = data.unread > 99 ? "99+" : data.unread || ""
        button.ariaLabel = data.unread ? `Chat, ${data.unread} non lus` : "Chat"
    })
}
