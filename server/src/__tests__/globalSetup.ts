import { MongoMemoryServer } from "mongodb-memory-server";

interface GlobalSetupContext {
    provide: (key: string, value: unknown) => void;
}

export default async function setup(
    context?: GlobalSetupContext,
): Promise<() => Promise<void>> {
    const mongoServer = await MongoMemoryServer.create();
    context?.provide("mongoUri", mongoServer.getUri());

    return async () => {
        await mongoServer.stop();
    };
}
