import { expect, test } from "bun:test"
import { countByDay } from "./countByDay"

const at = (date: string) => Date.parse(date)

test("counts the messages in the days of the user, with the days without any", () => {
    const hours = [
        { hour: at("2026-12-31T23:00Z"), count: 2 },
        // Still December 31 in Montreal
        { hour: at("2027-01-01T01:00Z"), count: 3 },
        // Too old
        { hour: at("2026-12-29T03:00Z"), count: 9 }
    ]
    const now = at("2027-01-01T12:00Z")
    expect(countByDay(hours, 3, now, "UTC")).toEqual([{ label: "30 déc.", value: 0 }, { label: "31 déc.", value: 2 }, { label: "1 janv.", value: 3 }])
    expect(countByDay(hours, 3, now, "America/Montreal")).toEqual([{ label: "30 déc.", value: 0 }, { label: "31 déc.", value: 5 }, { label: "1 janv.", value: 0 }])
})

test("does not forget a day when the clocks change", () => {
    // On March 14, they go from 2:00 to 3:00
    expect(countByDay([], 30, at("2027-03-15T04:30Z"), "America/Montreal").map(({ label }) => label)).toContain("14 mars")
    expect(countByDay([], 30, at("2027-03-15T04:30Z"), "America/Montreal").length).toBeGreaterThanOrEqual(30)
})
