export const OnlineDot = ({ isOnline }: { isOnline: boolean }) =>
    <span aria-hidden className={`size-2 shrink-0 rounded-full ${isOnline ? "bg-success" : "bg-tertiary/40"}`}/>
