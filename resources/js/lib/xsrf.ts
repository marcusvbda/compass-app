// Read on every request: the token changes on login and logout.
export function xsrfToken() {
    const prefix = 'XSRF-TOKEN=';
    const cookie = document.cookie.split('; ').find((entry) => entry.startsWith(prefix));

    return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : '';
}
