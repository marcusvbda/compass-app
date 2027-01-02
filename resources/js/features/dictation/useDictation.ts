import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { Dictation, DictationFailure } from '@/features/dictation/dictation';
import { type ApiError, send } from '@/lib/http';

/** The server cannot measure the time, so it limits the size, and the page stops here. */
export const maxSeconds = 120;

/** How many moments the wave shows, and how long each is. */
const moments = 60;
const moment = 80;

/** What each browser records: Chrome and Firefox the first, Safari the second. */
const types = ['audio/webm;codecs=opus', 'audio/mp4'];

/** What is open while the microphone is. */
interface Session {
    stop: () => void;
    abandon: () => void;
}

function failureOfMicrophone(error: unknown): DictationFailure {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'NotAllowedError' || name === 'SecurityError') {
        return 'denied';
    }

    return name === 'NotFoundError' || name === 'NotReadableError' ? 'no-microphone' : 'failed';
}

function failureOfRequest({ failure }: ApiError): DictationFailure {
    if (failure.kind === 'throttled' || (failure.kind === 'maestro-unavailable' && failure.reason === 'too_many')) {
        return 'too-many';
    }

    return failure.kind === 'maestro-unavailable' && failure.reason === 'over_budget' ? 'over-budget' : 'failed';
}

/** Turns the browser's recording sign off. */
function release(stream: MediaStream) {
    for (const track of stream.getTracks()) {
        track.stop();
    }
}

/** How far the sound goes from silence, from 0 to 1. */
function loudness(analyser: AnalyserNode, samples: Uint8Array<ArrayBuffer>) {
    analyser.getByteTimeDomainData(samples);
    const sum = samples.reduce((total, sample) => total + ((sample - 128) / 128) ** 2, 0);

    // Speech stays far from the loudest a microphone hears.
    return Math.min(1, Math.sqrt(sum / samples.length) * 4);
}

function record(
    stream: MediaStream,
    on: { moment: (level: number, seconds: number) => void; end: (recording: Blob) => void },
): Session {
    const pieces: Blob[] = [];
    const recorder = new MediaRecorder(stream, {
        mimeType: types.find((type) => MediaRecorder.isTypeSupported(type)),
        audioBitsPerSecond: 32_000,
    });
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    audio.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const began = performance.now();

    let abandoned = false;
    const stop = () => {
        if (recorder.state !== 'inactive') {
            recorder.stop();
        }
    };
    const timer = setInterval(() => {
        const seconds = (performance.now() - began) / 1000;
        on.moment(loudness(analyser, samples), Math.min(seconds, maxSeconds));
        if (seconds >= maxSeconds) {
            stop();
        }
    }, moment);

    recorder.ondataavailable = ({ data }) => void pieces.push(data);
    recorder.onstop = () => {
        clearInterval(timer);
        void audio.close();
        release(stream);
        if (!abandoned) {
            on.end(new Blob(pieces, { type: recorder.mimeType }));
        }
    };
    recorder.start();

    return {
        stop,
        abandon: () => {
            abandoned = true;
            stop();
        },
    };
}

const quiet: readonly number[] = Array<number>(moments).fill(0);

/** Records in the browser and has the server write it down. Without a server that can, there is no dictation. */
export function useDictation(available: boolean): Dictation | undefined {
    const [state, setState] = useState<{ status: 'idle' | 'asking' | 'recording'; failure: DictationFailure | null }>({
        status: 'idle',
        failure: null,
    });
    const [heard, setHeard] = useState({ levels: quiet, seconds: 0 });
    const session = useRef<Session>(null);
    const left = useRef(false);
    const writing = useMutation<{ text: string }, ApiError, Blob>({
        mutationFn: (recording) => {
            const form = new FormData();
            form.append('recording', recording);

            return send('/dictations', form);
        },
    });

    useEffect(() => {
        left.current = false;

        return () => {
            left.current = true;
            session.current?.abandon();
        };
    }, []);

    if (!available) {
        return undefined;
    }

    const fail = (failure: DictationFailure) => setState({ status: 'idle', failure });

    const start = async (onText: (text: string) => void) => {
        setState({ status: 'asking', failure: null });
        setHeard({ levels: quiet, seconds: 0 });
        let stream: MediaStream | undefined;
        try {
            // A page without HTTPS has no such thing.
            if (!navigator.mediaDevices) {
                fail('no-microphone');

                return;
            }
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (left.current) {
                release(stream);

                return;
            }
            session.current = record(stream, {
                moment: (level, seconds) =>
                    setHeard(({ levels }) => ({ levels: [...levels.slice(1), level], seconds })),
                end: (recording) => {
                    setState({ status: 'idle', failure: null });
                    writing.mutate(recording, {
                        onSuccess: ({ text }) => (text ? onText(text) : fail('silent')),
                        onError: (error) => fail(failureOfRequest(error)),
                    });
                },
            });
            setState({ status: 'recording', failure: null });
        } catch (error) {
            if (stream) {
                release(stream);
            }
            fail(failureOfMicrophone(error));
        }
    };

    return {
        status: writing.isPending ? 'transcribing' : state.status,
        failure: state.failure,
        ...heard,
        start: (onText) => void start(onText),
        stop: () => session.current?.stop(),
    };
}
