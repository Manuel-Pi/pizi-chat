import { index, layout, route, type RouteConfig } from "@react-router/dev/routes"

const getPages = (id: string, home: string) => [
    index(home, { id: `${id}/home` }),
    route("rooms/new", "routes/newRoom.tsx", { id: `${id}/newRoom` }),
    route("rooms/:id", "routes/room.tsx", { id: `${id}/room` })
]

export default [
    layout("routes/chat.tsx", { id: "allApps" }, getPages("allApps", "routes/home.tsx")),
    // The same pages in the iframe of an app, with only its rooms
    route("apps/:appId", "routes/chat.tsx", { id: "oneApp" }, getPages("oneApp", "routes/welcome.tsx")),
    route("error", "routes/loginError.tsx")
] satisfies RouteConfig
