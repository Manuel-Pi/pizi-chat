import { reactRouter } from "@react-router/dev/vite"
import tailwindcss from "@tailwindcss/vite"
import { piziServerUtils } from "pizi-server-utils/vite"
import { defineConfig } from "vite"

export default defineConfig({
    plugins: [tailwindcss(), reactRouter(), piziServerUtils()],
    // Without them, the first pages of the dev server do not respond, or load twice
    optimizeDeps: { include: ["pizi-react", "socket.io-client"] },
    // Not the default port: pizi-auth-server uses it, and both run at the same time
    server: { ws: { port: 24679 } }
})
