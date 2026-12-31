import { createRoot } from "react-dom/client"
import { MemoryRouter, useLocation } from "react-router"
import { faCompass } from "@fortawesome/free-solid-svg-icons/faCompass"
import { faHouse } from "@fortawesome/free-solid-svg-icons/faHouse"
import { PiziChat, piziChatApi } from "pizi-chat"
import { Button, MenuApp } from "pizi-react"
import "../src/web/app/app.css"

async function discuss(pathname: string) {
    const roomId = await piziChatApi.createRoom({ id: `page-${pathname.slice(1)}`, name: `Page ${pathname}` })
    await piziChatApi.openRoom(roomId)
}

const Page = () => {
    const { pathname } = useLocation()
    return <div className="p-4">
        <h1>Page {pathname}</h1>
        <Button onClick={() => discuss(pathname)}>Discuter de cette page</Button>
        <p><a href="/">Voir en plein écran</a></p>
        {Array.from({ length: 20 }, (_, index) => <p key={index}>Un texte assez long pour faire défiler la page sous la barre.</p>)}
    </div>
}

createRoot(document.body).render(<MemoryRouter>
    <MenuApp logo="Démo" user="Ada" links={[{ to: "/", title: "Accueil", icon: faHouse }, { to: "/carte", title: "Carte", icon: faCompass }]}>
        <Page/>
    </MenuApp>
    {/* shortcut: over the bar, because MenuApp has no place for it. A long name would go under it */}
    <PiziChat url="http://chat.pizi.localhost:3001" className="top-1.5 right-14 bottom-auto [--size:2.25rem]"/>
</MemoryRouter>)
