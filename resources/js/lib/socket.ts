/** The id of this tab's WebSocket connection, once there is one. */
let current: () => string | undefined = () => undefined;

export const socketId = () => current();

export function provideSocketId(provider: () => string | undefined) {
    current = provider;
}
