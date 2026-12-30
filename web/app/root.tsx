import type { ReactNode } from "react"
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useLocation, useRouteError } from "react-router"
import { Alerts, ErrorScreen } from "pizi-react"
import "./app.css"
import { Login } from "./Login"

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
    const error = useRouteError()
    const { pathname } = useLocation()
    // Only in an iframe: see member.server.ts
    if(isRouteErrorResponse(error) && error.status === 401) return <Login message="Vous n'êtes pas connecté." returnTo={pathname} target="_blank"/>
    return <ErrorScreen title="Oups !" notFoundMessage="Cette page n'existe pas." errorMessage="Une erreur inattendue est survenue." homeLabel="Retour à l'accueil"/>
}

export default Outlet
