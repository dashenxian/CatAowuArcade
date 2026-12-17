/**
 * Cat Aowu Arcade — 0-Cost WebRTC P2P 4-Digit Room Networking (via PeerJS)
 * Works directly on static hosting like Cloudflare Pages with no backend server.
 */

const ROOM_PREFIX = 'cat-aowu-v1-';

export class RoomNetwork {
  constructor(callbacks) {
    this.cb = callbacks; // { onReady, onConnected, onMessage, onDisconnected, onError }
    this.peer = null;
    this.conn = null;
    this.isHost = false;
    this.roomCode = '';
  }

  destroy() {
    if (this.conn) {
      try { this.conn.close(); } catch {}
      this.conn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
    this.roomCode = '';
    this.isHost = false;
  }

  _checkPeerJS() {
    if (typeof window.Peer === 'undefined') {
      this.cb.onError?.('peerjs-unavailable');
      return false;
    }
    return true;
  }

  createRoom() {
    if (!this._checkPeerJS()) return;
    this.destroy();
    this.isHost = true;
    const code = String(Math.floor(1000 + Math.random() * 9000));
    this.roomCode = code;

    this.peer = new window.Peer(ROOM_PREFIX + code, {
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:global.stun.twilio.com:3478' },
        ],
      },
    });

    this.peer.on('open', () => {
      this.cb.onReady?.(code);
    });

    this.peer.on('connection', (conn) => {
      // Accept first opponent
      if (this.conn && this.conn.open) {
        conn.close();
        return;
      }
      this.conn = conn;
      this._bindConn(conn);
    });

    this.peer.on('error', (err) => {
      if (err.type === 'unavailable-id') {
        // Rare 4-digit collision: retry with a new random code
        this.createRoom();
        return;
      }
      this.cb.onError?.(err.type || 'error');
    });
  }

  joinRoom(code) {
    if (!this._checkPeerJS()) return;
    const clean = String(code).replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) {
      this.cb.onError?.('invalid-code');
      return;
    }

    this.destroy();
    this.isHost = false;
    this.roomCode = clean;

    this.peer = new window.Peer({
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:global.stun.twilio.com:3478' },
        ],
      },
    });

    this.peer.on('open', () => {
      const conn = this.peer.connect(ROOM_PREFIX + clean, { reliable: true });
      this.conn = conn;
      this._bindConn(conn);
    });

    this.peer.on('error', (err) => {
      this.cb.onError?.(err.type || 'error');
    });
  }

  _bindConn(conn) {
    conn.on('open', () => {
      this.cb.onConnected?.({ isHost: this.isHost, roomCode: this.roomCode });
    });

    conn.on('data', (data) => {
      this.cb.onMessage?.(data);
    });

    conn.on('close', () => {
      this.cb.onDisconnected?.();
    });

    conn.on('error', () => {
      this.cb.onError?.('conn-error');
    });
  }

  send(payload) {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(payload);
      } catch {
        // ignore transient send error
      }
    }
  }
}
