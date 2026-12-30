import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"

export default defineConfig({
    plugins: [tailwindcss()],
    // Another address than the chat, like a real app
    server: { port: 3002, strictPort: true, open: "http://demo.pizi.localhost:3002" }
})
