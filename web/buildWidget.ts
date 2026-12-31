// Each app loads widget.js on all its pages. Vite only copies it: this makes it smaller
const { outputs: [widget] } = await Bun.build({ entrypoints: ["public/widget.js"], minify: true, format: "iife" })
// The only line breaks left are in its CSS and its HTML
await Bun.write("build/client/widget.js", (await widget.text()).trim().replace(/\n\s*/g, ""))
