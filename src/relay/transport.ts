export const PROGRAM_ID = import.meta.env?.VITE_RELAY_PROGRAM_ID || 'mrpoker'
const ID = /^[A-Za-z0-9_-]{1,64}$/
const BASE_URL = 'wss://myrelay.moongux.workers.dev/ws/'

export function isId(value: unknown): value is string {
  return typeof value === 'string' && ID.test(value)
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

type Socket = Pick<WebSocket, 'send' | 'close' | 'readyState' | 'onmessage' | 'onclose' | 'onerror'>
export type OpenSocket = (url: string) => Socket

type Listener = {
  snapshot(value: unknown, version: number, from: string | null): void
  event(data: unknown, from: string): void
  disconnected(): void
  error(reason: string): void
}

// The first frame replaces the local snapshot. No messages are queued across connections.
export function connect(
  code: string,
  listener: Listener,
  open: OpenSocket = (url) => new WebSocket(url),
) {
  let socket: Socket | null = null
  let clientId: string | null = null
  let retries = 0
  let timer: ReturnType<typeof setTimeout>
  let closed = false

  function detach() {
    clearTimeout(timer)
    clientId = null
    const previous = socket
    socket = null
    previous?.close()
  }

  function reconnect() {
    if (closed) return
    detach()
    if (retries >= 5) {
      listener.error('릴레이에 연결할 수 없습니다. 네트워크와 프로그램 등록, 방 설정을 확인해 주세요.')
      return
    }
    timer = setTimeout(start, 450 * 2 ** retries++ + Math.random() * 300)
    listener.disconnected()
  }

  function start() {
    if (closed) return
    if (!isId(PROGRAM_ID) || !isId(code))
      return listener.error('릴레이 프로그램 또는 방 코드가 올바르지 않습니다.')
    let active: Socket
    try {
      active = open(BASE_URL + PROGRAM_ID + '/' + code)
    } catch {
      return reconnect()
    }
    socket = active
    timer = setTimeout(reconnect, 10000)
    active.onerror = () => {} // The following close frame carries the policy code.
    active.onclose = ({ code }) => {
      if (active !== socket) return
      if (code === 4001) listener.error('삭제된 방입니다. 새 방을 만들어 주세요.')
      else reconnect()
    }
    active.onmessage = ({ data }) => {
      if (active !== socket || typeof data !== 'string') return
      let msg: unknown
      try {
        msg = JSON.parse(data)
      } catch {
        return
      }
      if (!isObject(msg)) return
      if (msg.type === 'error') return listener.error('릴레이에서 요청을 처리할 수 없습니다.')
      if (
        msg.type === 'event' &&
        clientId &&
        msg.name === 'poker' &&
        isId(msg.from) &&
        msg.from !== clientId
      ) {
        return listener.event(msg.data, msg.from)
      }
      if (typeof msg.version !== 'number' || !Number.isSafeInteger(msg.version) || msg.version < 0)
        return
      if (
        msg.type === 'session.ready' &&
        !clientId &&
        msg.programId === PROGRAM_ID &&
        msg.sessionId === code &&
        isId(msg.clientId) &&
        isObject(msg.state)
      ) {
        clearTimeout(timer)
        timer = setTimeout(() => {
          retries = 0
        }, 30000)
        clientId = msg.clientId
        listener.snapshot(msg.state.table, msg.version, null)
      } else if (msg.type === 'state.changed' && clientId && msg.key === 'table' && isId(msg.from)) {
        listener.snapshot(msg.value, msg.version, msg.from === clientId ? '' : msg.from)
      }
    }
  }

  function send(message: object) {
    if (!clientId || !socket || socket.readyState !== 1) return false
    try {
      socket.send(JSON.stringify(message))
      return true
    } catch {
      reconnect()
      return false
    }
  }

  queueMicrotask(start)
  return {
    event: (data: object) => send({ type: 'event', name: 'poker', data }),
    write: (value: object) => send({ type: 'state.set', key: 'table', value }),
    reconnect,
    close() {
      closed = true
      detach()
    },
  }
}
