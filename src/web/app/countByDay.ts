const HOUR = 60 * 60 * 1000

/** One bar for each of the last days, the last one is the day of "now". From hours, because the days depend on the time zone */
export function countByDay(hours: { hour: number, count: number }[], days: number, now: number, timeZone: string) {
    const format = new Intl.DateTimeFormat("fr", { day: "numeric", month: "short", timeZone })
    const counts = new Map<string, number>()
    // Hour by hour: when the clocks change, a day does not have 24 of them
    for(let time = now - (days - 1) * 24 * HOUR; time <= now; time += HOUR) counts.set(format.format(time), 0)
    for(const { hour, count } of hours) {
        const day = format.format(hour)
        if(counts.has(day)) counts.set(day, counts.get(day)! + count)
    }
    return [...counts].map(([label, value]) => ({ label, value }))
}
