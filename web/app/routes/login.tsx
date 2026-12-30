import { Button, TextInput } from "pizi-react"

// The login of pizi-auth-server will replace this page
export default function Login() {
    return <main className="mx-auto max-w-80 p-4">
        <title>Pizi Chat</title>
        <h1>Pizi Chat</h1>
        <p>Vous n'êtes pas connecté.</p>
        {import.meta.env.DEV && <form action="/dev-login" className="flex flex-col gap-4">
            <TextInput label="Nom, pour essayer" name="username" required maxLength={50}/>
            <Button type="submit">Entrer</Button>
        </form>}
    </main>
}
