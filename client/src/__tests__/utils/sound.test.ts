import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class FakeOscillator {
    type = "sine";
    frequency = { value: 0 };
    connect = vi.fn();
    start = vi.fn();
    stop = vi.fn();
}

class FakeGain {
    gain = {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
    };
    connect = vi.fn();
}

class FakeAudioContext {
    static instances: FakeAudioContext[] = [];
    state: AudioContextState = "running";
    currentTime = 1;
    destination = {};
    resume = vi.fn(async () => {
        this.state = "running";
    });
    oscillators: FakeOscillator[] = [];
    gains: FakeGain[] = [];
    createOscillator = vi.fn(() => {
        const oscillator = new FakeOscillator();
        this.oscillators.push(oscillator);
        return oscillator;
    });
    createGain = vi.fn(() => {
        const gain = new FakeGain();
        this.gains.push(gain);
        return gain;
    });

    constructor() {
        FakeAudioContext.instances.push(this);
    }
}

const originalAudioContext = Object.getOwnPropertyDescriptor(
    window,
    "AudioContext",
);
const originalWebkitAudioContext = Object.getOwnPropertyDescriptor(
    window,
    "webkitAudioContext",
);

function setAudioContext(value: unknown) {
    Object.defineProperty(window, "AudioContext", {
        configurable: true,
        writable: true,
        value,
    });
}

async function loadSound() {
    vi.resetModules();
    return import("../../utils/sound");
}

beforeEach(() => {
    vi.useFakeTimers();
    FakeAudioContext.instances = [];
    setAudioContext(FakeAudioContext);
    Reflect.deleteProperty(
        window as unknown as Record<string, unknown>,
        "webkitAudioContext",
    );
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    if (originalAudioContext) {
        Object.defineProperty(window, "AudioContext", originalAudioContext);
    } else {
        Reflect.deleteProperty(
            window as unknown as Record<string, unknown>,
            "AudioContext",
        );
    }
    if (originalWebkitAudioContext) {
        Object.defineProperty(
            window,
            "webkitAudioContext",
            originalWebkitAudioContext,
        );
    }
});

describe("utils de som", () => {
    it("não falha quando o navegador não oferece AudioContext", async () => {
        setAudioContext(undefined);
        const sound = await loadSound();

        sound.initSound();
        await expect(sound.playNotificationSound()).resolves.toBeUndefined();
        sound.playRingtone();
        expect(() => sound.stopRingtone()).not.toThrow();
    });

    it("inicializa o contexto sob demanda e toca o som de notificação", async () => {
        const sound = await loadSound();
        const addEventListener = vi.spyOn(window, "addEventListener");

        sound.initSound();
        sound.initSound();
        expect(addEventListener).toHaveBeenCalledWith(
            "pointerdown",
            expect.any(Function),
            expect.objectContaining({ once: true, capture: true }),
        );
        expect(
            addEventListener.mock.calls.filter(([event]) => event === "keydown"),
        ).toHaveLength(1);

        await sound.playNotificationSound();

        expect(FakeAudioContext.instances).toHaveLength(1);
        const ctx = FakeAudioContext.instances[0];
        expect(ctx.createOscillator).toHaveBeenCalledTimes(1);
        expect(ctx.createGain).toHaveBeenCalledTimes(1);
        const oscillator = ctx.oscillators[0];
        expect(oscillator.frequency.value).toBe(880);
        expect(oscillator.start).toHaveBeenCalledWith(1);
        expect(oscillator.stop).toHaveBeenCalledWith(1.25);
        expect(oscillator.connect).toHaveBeenCalledWith(ctx.gains[0]);
        expect(ctx.gains[0].connect).toHaveBeenCalledWith(ctx.destination);
    });

    it("retoma um contexto suspenso e ignora estado ainda suspenso", async () => {
        const sound = await loadSound();
        setAudioContext(
            class extends FakeAudioContext {
                constructor() {
                    super();
                    this.state = "suspended";
                }
            },
        );

        await sound.playNotificationSound();
        const ctx = FakeAudioContext.instances[0];
        expect(ctx.resume).toHaveBeenCalledTimes(1);
        expect(ctx.createOscillator).toHaveBeenCalledTimes(1);

        const stuck = new FakeAudioContext();
        stuck.state = "suspended";
        stuck.resume = vi.fn(async () => {});
        FakeAudioContext.instances = [stuck];
        vi.resetModules();
        setAudioContext(function SuspendedContext() {
            return stuck;
        });
        const stuckSound = await import("../../utils/sound");
        await stuckSound.playNotificationSound();
        expect(stuck.resume).toHaveBeenCalledTimes(1);
        expect(stuck.createOscillator).not.toHaveBeenCalled();
    });

    it("toca o toque repetidamente até ser interrompido", async () => {
        const sound = await loadSound();

        sound.playRingtone();
        const ctx = FakeAudioContext.instances[0];
        expect(ctx.oscillators).toHaveLength(2);
        expect(ctx.gains).toHaveLength(2);
        expect(ctx.oscillators[0].frequency.value).toBe(440);
        expect(ctx.oscillators[1].frequency.value).toBe(480);
        expect(ctx.oscillators[0].start).toHaveBeenCalledTimes(1);

        sound.playRingtone();
        expect(FakeAudioContext.instances).toHaveLength(1);
        expect(ctx.oscillators).toHaveLength(2);

        vi.advanceTimersByTime(1600);
        expect(ctx.oscillators).toHaveLength(4);

        sound.stopRingtone();
        vi.advanceTimersByTime(3200);
        expect(ctx.oscillators).toHaveLength(4);
        expect(() => sound.stopRingtone()).not.toThrow();
    });

    it("não inicia o intervalo do toque quando o contexto está suspenso", async () => {
        class Suspended extends FakeAudioContext {
            constructor() {
                super();
                this.state = "suspended";
                this.resume = vi.fn(async () => {});
            }
        }
        setAudioContext(Suspended);
        const sound = await loadSound();

        sound.playRingtone();
        const ctx = FakeAudioContext.instances[0];
        expect(ctx.oscillators).toHaveLength(0);
        vi.advanceTimersByTime(1600);
        expect(ctx.oscillators).toHaveLength(0);
        sound.stopRingtone();
    });
});
