import { useSyncExternalStore } from "react"

const subscribe = () => () => {}
const format = new Intl.DateTimeFormat("fr", { dateStyle: "short", timeStyle: "short" })

/** Written only in the browser: the server does not know the time zone of the user */
export function Time({ value }: { value: number }) {
    const text = useSyncExternalStore(subscribe, () => format.format(value), () => "")
    return <time dateTime={new Date(value).toISOString()}>{text}</time>
}
