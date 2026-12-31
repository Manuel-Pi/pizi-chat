import type { Request, Response } from "express"
import type { UserRequest } from "pizi-server-utils/auth"
import { HttpErrors } from "pizi-server-utils/errors"
import { MemberDbAdapter } from "../members/members"
import { findAudio } from "./messages"

/** GET /audio/:id, with the id of the message */
export async function audioRoute(req: Request<{ id: string }>, res: Response) {
    const userId = (req as unknown as UserRequest).token?.user.id
    const member = userId && await MemberDbAdapter.findOne(userId)
    if(!member) throw new HttpErrors.Unauthorized()
    const { type, data } = await findAudio(member, req.params.id)
    res.set({ "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=31536000, immutable" })
    // Safari refuses to play a sound that it cannot ask in parts
    const ranges = req.range(data.length, { combine: true })
    if(!Array.isArray(ranges)) return res.end(data)
    const [{ start, end }] = ranges
    res.status(206).set("Content-Range", `bytes ${start}-${end}/${data.length}`).end(data.subarray(start, end + 1))
}
