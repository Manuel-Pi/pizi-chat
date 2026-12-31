import { index, layout, route, type RouteConfig } from "@react-router/dev/routes"

const getPages = (id: string) => [
    index("routes/welcome.tsx", { id: `${id}/welcome` }),
    route("rooms/new", "routes/newRoom.tsx", { id: `${id}/newRoom` }),
    route("rooms/:id", "routes/room.tsx", { id: `${id}/room` })
]

export default [
    layout("routes/chat.tsx", { id: "allApps" }, getPages("allApps")),
    // The same pages in the iframe of an app, with only its rooms
    route("apps/:appId", "routes/chat.tsx", { id: "oneApp" }, getPages("oneApp")),
    route("error", "routes/loginError.tsx")
] satisfies RouteConfig
