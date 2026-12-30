import { useLoaderData, type LoaderFunctionArgs } from "react-router"
import { userContext } from "pizi-server-utils/ssr"

export function loader({ context }: LoaderFunctionArgs) {
    return { isConnected: context.get(userContext) !== null }
}

export default function Home() {
    const { isConnected } = useLoaderData<typeof loader>()
    return <div className="p-4">
        <title>Pizi Chat</title>
        <h1>Pizi Chat</h1>
        <p>{isConnected ? "Vous êtes connecté." : "Vous n'êtes pas connecté."}</p>
    </div>
}
