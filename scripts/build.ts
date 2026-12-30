// Builds dist/, all that Node needs to run the chat: the image contains nothing else.
import { $ } from "bun"

await $`rm -rf dist`
await $`bunx --bun react-router build`.cwd("web")
await Bun.build({
    // Together, with splitting: the pages must use the mongoService that the server started, not their own copy
    entrypoints: ["server.ts", "web/build/server/index.js"],
    splitting: true,
    target: "node",
    // Native code: Bun would write the path of this computer
    external: ["bcrypt"],
    define: { "process.env.NODE_ENV": '"production"' },
    // The names of the classes are the ones of the collections
    minify: { keepNames: true },
    root: ".",
    outdir: "dist"
})
await $`cp -R web/build/client dist/web/build`
await $`mkdir dist/node_modules && cp -R node_modules/bcrypt node_modules/node-gyp-build dist/node_modules`
