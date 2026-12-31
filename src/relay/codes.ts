const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const randomId = (length: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => alphabet[byte % 32]).join('')

export const createRoomCode = () => randomId(6)
export const isRoomCode = (code: string) => /^[A-Z0-9]{6}$/.test(code)
export const newId = () => randomId(20)
