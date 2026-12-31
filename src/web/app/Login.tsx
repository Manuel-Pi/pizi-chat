import { useEffect } from "react"
import { useRevalidator } from "react-router"
import { Button } from "pizi-react"
import { APP_NAME } from "./appName"

interface LoginProps {
    message: string
    returnTo: string
    target?: "_blank"
}

export function Login({ message, returnTo, target }: LoginProps) {
    const { revalidate } = useRevalidator()

    // The user comes back from the login in the other tab
    useEffect(() => {
        const onChange = () => { if(!document.hidden) revalidate() }
        document.addEventListener("visibilitychange", onChange)
        return () => document.removeEventListener("visibilitychange", onChange)
    }, [revalidate])

    return <main className="mx-auto max-w-80 p-4">
        <title>{APP_NAME}</title>
        <h1>{APP_NAME}</h1>
        <p>{message}</p>
        <Button className="no-underline" nativeButton={false} render={<a href={`/auth/login?${new URLSearchParams({ returnTo })}`} target={target}/>}>Se connecter</Button>
    </main>
}
