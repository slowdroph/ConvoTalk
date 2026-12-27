import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { inject } from "vitest";

const SHARED_URI_KEY = "mongoUri";
let mongoServer: MongoMemoryServer | null = null;

function getSharedUri(): string | undefined {
    try {
        return (inject as unknown as (key: string) => string | undefined)(
            SHARED_URI_KEY,
        );
    } catch {
        return undefined;
    }
}

async function connect(uri: string, dbName: string): Promise<void> {
    await mongoose.connect(uri, { dbName });
    await Promise.all(
        Object.values(mongoose.models).map((model) => model.init()),
    );
}

export async function startTestDb(): Promise<void> {
    if (mongoose.connection.readyState === 1) return;
    const uri = getSharedUri();
    if (uri) {
        const workerId = process.env.VITEST_WORKER_ID ?? "0";
        await connect(uri, `test_worker_${workerId}`);
        return;
    }
    mongoServer = await MongoMemoryServer.create();
    await connect(mongoServer.getUri(), "test");
}

export async function stopTestDb(): Promise<void> {
    await mongoose.disconnect();
    if (mongoServer) {
        await mongoServer.stop();
        mongoServer = null;
    }
}

export async function clearTestDb(): Promise<void> {
    const collections = mongoose.connection.collections;
    await Promise.all(
        Object.values(collections).map((col) => col.deleteMany({})),
    );
}
