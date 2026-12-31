import { useEffect } from "react"
import { useRevalidator } from "react-router"
import { Button, TitleScreen } from "pizi-react"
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

    return <TitleScreen name={APP_NAME} src="/icon.svg">
        <title>{APP_NAME}</title>
        <div className="flex flex-col items-center p-4 text-center">
            <h1 className="text-xl text-foreground">{message}</h1>
            <Button className="mt-4 no-underline" nativeButton={false} render={<a href={`/auth/login?${new URLSearchParams({ returnTo })}`} target={target}/>}>Se connecter</Button>
        </div>
    </TitleScreen>
}
