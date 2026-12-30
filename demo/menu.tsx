import type { HTMLAttributes } from "react"
import { createRoot } from "react-dom/client"
import { MemoryRouter, useLocation } from "react-router"
import { faCompass } from "@fortawesome/free-solid-svg-icons/faCompass"
import { faHouse } from "@fortawesome/free-solid-svg-icons/faHouse"
import { MenuApp } from "pizi-react"
import "../web/app/app.css"

declare module "react" {
    namespace JSX {
        interface IntrinsicElements { "pizi-chat": HTMLAttributes<HTMLElement> }
    }
}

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
    <pizi-chat className="top-1.5 right-14 bottom-auto [--size:2.25rem]"/>
</MemoryRouter>)
