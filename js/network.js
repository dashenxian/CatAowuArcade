/**
 * Cat Aowu Arcade — 0-Cost Encrypted WebSocket Relay (MQTT over WSS)
 * Works across all mobile 4G/5G/WiFi networks & TikTok WebViews with 0 NAT issues.
 */

const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];
const TOPIC_PREFIX = 'cat-aowu-v2/r';

function randomId(len = 8) {
  return Math.random().toString(36).slice(2, 2 + len);
}

export class RoomNetwork {
  constructor(callbacks) {
    this.cb = callbacks; // { onReady, onConnected, onMessage, onDisconnected, onError }
    this.client = null;
    this.isHost = false;
    this.roomCode = '';
    this.mySid = '';
    this.peerSid = '';
    this.connected = false;
    this.joinTimer = null;
    this.heartbeatTimer = null;
    this.lastPeerSeen = 0;
  }

  destroy() {
    if (this.joinTimer) {
      clearInterval(this.joinTimer);
      this.joinTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.client) {
      if (this.connected && this.roomCode) {
        this._publishRaw({ _sys: 'leave', sid: this.mySid });
      }
      try {
        this.client.end(true);
      } catch {}
      this.client = null;
    }
    this.roomCode = '';
    this.isHost = false;
    this.mySid = '';
    this.peerSid = '';
    this.connected = false;
  }

  _checkLib() {
    if (typeof window.mqtt === 'undefined') {
      this.cb.onError?.('mqtt-unavailable');
      return false;
    }
    return true;
  }

  _inTopic() {
    return `${TOPIC_PREFIX}/${this.roomCode}/${this.isHost ? 'c2h' : 'h2c'}`;
  }

  _outTopic() {
    return `${TOPIC_PREFIX}/${this.roomCode}/${this.isHost ? 'h2c' : 'c2h'}`;
  }

  _connectBroker(brokerIndex, onSubscribed) {
    if (brokerIndex >= BROKERS.length) {
      this.cb.onError?.('broker-failed');
      return;
    }
    const url = BROKERS[brokerIndex];
    let settled = false;

    const client = window.mqtt.connect(url, {
      clientId: `cat_${this.mySid}_${randomId(4)}`,
      clean: true,
      connectTimeout: 5000,
      reconnectPeriod: 0, // handle fallback manually
      keepalive: 25,
    });
    this.client = client;

    const fallbackTimer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try { client.end(true); } catch {}
        this._connectBroker(brokerIndex + 1, onSubscribed);
      }
    }, 5200);

    client.on('connect', () => {
      if (settled) return;
      settled = true;
      clearTimeout(fallbackTimer);

      client.subscribe(this._inTopic(), { qos: 0 }, (err) => {
        if (err) {
          this.cb.onError?.('subscribe-failed');
          return;
        }
        onSubscribed();
      });
    });

    client.on('message', (_topic, payload) => {
      let msg;
      try {
        msg = JSON.parse(payload.toString());
      } catch {
        return;
      }
      this._handleIncoming(msg);
    });

    client.on('error', () => {
      if (!settled) {
        settled = true;
        clearTimeout(fallbackTimer);
        try { client.end(true); } catch {}
        this._connectBroker(brokerIndex + 1, onSubscribed);
      } else if (this.connected) {
        this.cb.onError?.('conn-error');
      }
    });

    client.on('close', () => {
      if (settled && this.connected) {
        this.connected = false;
        this.cb.onDisconnected?.();
      }
    });
  }

  createRoom() {
    if (!this._checkLib()) return;
    this.destroy();
    this.isHost = true;
    this.mySid = randomId(10);
    this.roomCode = String(Math.floor(1000 + Math.random() * 9000));

    this._connectBroker(0, () => {
      this.cb.onReady?.(this.roomCode);
    });
  }

  joinRoom(code) {
    if (!this._checkLib()) return;
    const clean = String(code).replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) {
      this.cb.onError?.('invalid-code');
      return;
    }

    this.destroy();
    this.isHost = false;
    this.mySid = randomId(10);
    this.roomCode = clean;

    this._connectBroker(0, () => {
      let attempts = 0;
      const sendJoin = () => {
        if (this.connected) return;
        attempts += 1;
        if (attempts > 6) {
          clearInterval(this.joinTimer);
          this.joinTimer = null;
          this.cb.onError?.('room-not-found');
          return;
        }
        this._publishRaw({ _sys: 'join', sid: this.mySid });
      };
      sendJoin();
      this.joinTimer = setInterval(sendJoin, 1200);
    });
  }

  _handleIncoming(msg) {
    if (!msg || typeof msg !== 'object') return;

    // System handshake & keepalive messages
    if (msg._sys) {
      if (this.isHost && msg._sys === 'join' && msg.sid) {
        if (!this.connected) {
          this.peerSid = msg.sid;
          this.connected = true;
          this.lastPeerSeen = Date.now();
          this._publishRaw({ _sys: 'welcome', sid: this.mySid, to: msg.sid });
          this._startHeartbeat();
          this.cb.onConnected?.({ isHost: true, roomCode: this.roomCode });
        } else if (this.peerSid === msg.sid) {
          // Re-ack if guest missed first welcome
          this._publishRaw({ _sys: 'welcome', sid: this.mySid, to: msg.sid });
        }
        return;
      }

      if (!this.isHost && msg._sys === 'welcome' && msg.to === this.mySid) {
        if (!this.connected) {
          this.peerSid = msg.sid;
          this.connected = true;
          this.lastPeerSeen = Date.now();
          if (this.joinTimer) {
            clearInterval(this.joinTimer);
            this.joinTimer = null;
          }
          this._startHeartbeat();
          this.cb.onConnected?.({ isHost: false, roomCode: this.roomCode });
        }
        return;
      }

      if (msg._sys === 'ping' && msg.sid === this.peerSid) {
        this.lastPeerSeen = Date.now();
        return;
      }

      if (msg._sys === 'leave' && msg.sid === this.peerSid && this.connected) {
        this.connected = false;
        this.cb.onDisconnected?.();
        return;
      }
      return;
    }

    // Gameplay message from matched peer
    if (!this.connected || (msg._sid && msg._sid !== this.peerSid)) return;
    this.lastPeerSeen = Date.now();
    this.cb.onMessage?.(msg);
  }

  _startHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(() => {
      if (!this.connected) return;
      this._publishRaw({ _sys: 'ping', sid: this.mySid });
      if (Date.now() - this.lastPeerSeen > 14000) {
        this.connected = false;
        this.cb.onDisconnected?.();
      }
    }, 4000);
  }

  _publishRaw(obj) {
    if (!this.client || !this.client.connected || !this.roomCode) return;
    try {
      this.client.publish(this._outTopic(), JSON.stringify(obj), { qos: 0 });
    } catch {}
  }

  send(payload) {
    if (!this.connected) return;
    this._publishRaw({ ...payload, _sid: this.mySid });
  }
}
