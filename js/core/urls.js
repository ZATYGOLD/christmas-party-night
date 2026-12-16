const baseUrl = () => `${location.origin}${location.pathname}`;

export const joinUrl = (code) => `${baseUrl()}?room=${code}`;
export const screenUrl = (code) => `${baseUrl()}?room=${code}&view=screen`;

export function setRoomInUrl(code) {
  history.replaceState(null, '', code ? `?room=${code}` : location.pathname);
}
