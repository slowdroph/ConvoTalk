export default function SettingsSkeleton() {
    return (
        <div className="h-full bg-surface-container-low ">
            <div className="max-w-2xl mx-auto px-4 py-8">
                <div className="flex items-center gap-4 mb-8">
                    <div className="w-6 h-6 bg-surface-container-highest rounded animate-pulse " />
                    <div className="w-40 h-6 bg-surface-container-highest rounded animate-pulse " />
                </div>
                <div className="space-y-8">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <div
                            key={i}
                            className="bg-surface-container rounded-2xl p-6 border border-outline-variant shadow-sm space-y-4   "
                        >
                            <div className="w-1/3 h-4 bg-surface-container-highest rounded animate-pulse " />
                            <div className="h-10 bg-surface-container-highest rounded-lg animate-pulse " />
                            <div className="h-10 bg-surface-container-highest rounded-lg animate-pulse " />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
