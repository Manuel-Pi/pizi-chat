import { index, layout, route, type RouteConfig } from "@react-router/dev/routes"

export default [
    layout("routes/chat.tsx", [
        index("routes/welcome.tsx"),
        route("rooms/new", "routes/newRoom.tsx"),
        route("rooms/:id", "routes/room.tsx")
    ]),
    route("login", "routes/login.tsx")
] satisfies RouteConfig
