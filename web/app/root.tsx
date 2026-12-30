import type { ReactNode } from "react"
import { Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router"
import { Alerts, ErrorScreen } from "pizi-react"
import "./app.css"

export function Layout({ children }: { children: ReactNode }) {
    return <html lang="fr">
        <head>
            <meta charSet="utf-8"/>
            <meta name="viewport" content="width=device-width, initial-scale=1"/>
            <link rel="icon" href="/icon.svg"/>
            <Meta/>
            <Links/>
        </head>
        <body>
            {children}
            {/* At the top: the field to write a message is at the bottom */}
            <Alerts closeLabel="Fermer" className="top-4 bottom-auto"/>
            <ScrollRestoration/>
            <Scripts/>
        </body>
    </html>
}

export function ErrorBoundary() {
    return <ErrorScreen title="Oups !" notFoundMessage="Cette page n'existe pas." errorMessage="Une erreur inattendue est survenue." homeLabel="Retour à l'accueil"/>
}

export default Outlet
