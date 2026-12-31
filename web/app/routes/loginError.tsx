import { Login } from "../Login"

// loginRouter comes here when a login fails
export default function LoginError() {
    return <Login message="La connexion a échoué." returnTo="/"/>
}
