import { useSyncExternalStore } from "react"

const subscribe = () => () => {}
const format = new Intl.DateTimeFormat("fr", { dateStyle: "short", timeStyle: "short" })

/** The server does not know it: the page starts with UTC */
export const useTimeZone = () => useSyncExternalStore(subscribe, () => format.resolvedOptions().timeZone, () => "UTC")

/** Written only in the browser: the server does not know the time zone of the user */
export function Time({ value }: { value: number }) {
    const text = useSyncExternalStore(subscribe, () => format.format(value), () => "")
    return <time dateTime={new Date(value).toISOString()}>{text}</time>
}
