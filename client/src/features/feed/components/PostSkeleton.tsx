export default function PostSkeleton() {
    return (
        <div className="animate-pulse overflow-hidden rounded-xl border border-outline-variant bg-surface-container shadow-sm  ">
            <div className="flex items-center gap-3 p-4 sm:p-5">
                <div className="h-10 w-10 rounded-full bg-surface-container-highest " />
                <div className="flex-1 space-y-2">
                    <div className="h-3 w-32 rounded bg-surface-container-highest " />
                    <div className="h-2.5 w-20 rounded bg-surface-container-high " />
                </div>
            </div>
            <div className="space-y-2 px-4 pb-4 sm:px-5">
                <div className="h-3 w-full rounded bg-surface-container-highest " />
                <div className="h-3 w-4/5 rounded bg-surface-container-highest " />
                <div className="h-3 w-2/3 rounded bg-surface-container-high " />
            </div>
            <div className="flex gap-4 border-t border-outline-variant px-4 py-3  sm:px-5">
                <div className="h-3 w-16 rounded bg-surface-container-highest " />
                <div className="h-3 w-20 rounded bg-surface-container-high " />
            </div>
        </div>
    );
}
