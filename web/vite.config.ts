import { reactRouter } from "@react-router/dev/vite"
import tailwindcss from "@tailwindcss/vite"
import { piziServerUtils } from "pizi-server-utils/vite"
import { defineConfig } from "vite"

export default defineConfig({
    plugins: [tailwindcss(), reactRouter(), piziServerUtils()],
    // Without it, the first page of the dev server does not respond
    optimizeDeps: { include: ["pizi-react"] },
    // Not the default port: pizi-auth-server uses it, and both run at the same time
    server: { ws: { port: 24679 } }
})
