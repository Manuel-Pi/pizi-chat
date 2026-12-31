import { createRoot } from "react-dom/client"
import { MemoryRouter, useLocation } from "react-router"
import { faCompass } from "@fortawesome/free-solid-svg-icons/faCompass"
import { faHouse } from "@fortawesome/free-solid-svg-icons/faHouse"
import { PiziChat } from "pizi-chat"
import { MenuApp } from "pizi-react"
import "../web/app/app.css"

const Page = () => <div className="p-4">
    <h1>Page {useLocation().pathname}</h1>
    <a href="/">Voir en plein écran</a>
    {Array.from({ length: 20 }, (_, index) => <p key={index}>Un texte assez long pour faire défiler la page sous la barre.</p>)}
</div>

createRoot(document.body).render(<MemoryRouter>
    <MenuApp logo="Démo" user="Ada" links={[{ to: "/", title: "Accueil", icon: faHouse }, { to: "/carte", title: "Carte", icon: faCompass }]}>
        <Page/>
    </MenuApp>
    {/* shortcut: over the bar, because MenuApp has no place for it. A long name would go under it */}
    <PiziChat url="http://chat.pizi.localhost:3001" className="top-1.5 right-14 bottom-auto [--size:2.25rem]"/>
</MemoryRouter>)
