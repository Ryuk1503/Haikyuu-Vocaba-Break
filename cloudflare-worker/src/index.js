/**
 * HAIKYU!! VOBACA!! BREAK — Free-Tier Cloudflare Workers + SQLite Durable Objects Backend
 * Auto-Skill Online Multiplayer using WebSocket Hibernation API (0 idle compute cost).
 */
import { DurableObject } from 'cloudflare:workers';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

function randomRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);
    if (url.pathname === '/api/health') {
      return jsonResponse({ ok: true, engine: 'haikyuu-vobaca-break-cf-free' });
    }
    if (url.pathname === '/api/rooms') {
      const lobbyStub = env.LOBBY.get(env.LOBBY.idFromName('global-lobby'));
      return lobbyStub.fetch(request);
    }
    const wsMatch = url.pathname.match(/^\/ws\/room\/([A-Z0-9]{4,8})$/i);
    if (wsMatch) {
      const roomId = wsMatch[1].toUpperCase();
      const roomStub = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(roomId));
      return roomStub.fetch(request);
    }
    return jsonResponse({ ok: true, message: 'HAIKYU!! VOBACA!! BREAK Cloudflare Worker is live.' });
  },
};

export class LobbyDO extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    const rooms = (await this.ctx.storage.get('rooms')) || {};
    const now = Date.now();
    let changed = false;
    for (const [id, info] of Object.entries(rooms)) {
      if (now - info.updatedAt > 2 * 60 * 60 * 1000 || info.playerCount <= 0 || info.started) {
        delete rooms[id];
        changed = true;
      }
    }
    if (changed) await this.ctx.storage.put('rooms', rooms);

    if (request.method === 'GET') {
      const openRooms = Object.values(rooms)
        .filter((r) => !r.started && r.playerCount < 2)
        .sort((a, b) => b.createdAt - a.createdAt);
      return jsonResponse({ ok: true, rooms: openRooms });
    }

    if (request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      if (url.searchParams.get('internal') === 'update') {
        const { roomId, hostName, playerCount, started } = body;
        if (!playerCount || started) {
          delete rooms[roomId];
        } else {
          rooms[roomId] = {
            roomId,
            hostName: hostName || rooms[roomId]?.hostName || 'Player 1',
            playerCount,
            started: Boolean(started),
            createdAt: rooms[roomId]?.createdAt || now,
            updatedAt: now,
          };
        }
        await this.ctx.storage.put('rooms', rooms);
        return jsonResponse({ ok: true });
      }
      const roomId = randomRoomCode();
      rooms[roomId] = {
        roomId,
        hostName: String(body.hostName || 'Player 1').slice(0, 24),
        playerCount: 1,
        started: false,
        createdAt: now,
        updatedAt: now,
      };
      await this.ctx.storage.put('rooms', rooms);
      return jsonResponse({ ok: true, roomId });
    }
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }
}

export class GameRoomDO extends DurableObject {
  async getRoomData() {
    return (await this.ctx.storage.get('room')) || {
      roomId: '',
      playerNames: { 1: null, 2: null },
      playerDecks: { 1: null, 2: null },
      started: false,
      autoState: null,
    };
  }
  async saveRoomData(room) {
    await this.ctx.storage.put('room', room);
  }
  async syncLobby(room) {
    try {
      const count = (room.playerNames[1] ? 1 : 0) + (room.playerNames[2] ? 1 : 0);
      const lobbyStub = this.env.LOBBY.get(this.env.LOBBY.idFromName('global-lobby'));
      await lobbyStub.fetch('https://lobby.internal/api/rooms?internal=update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: room.roomId,
          hostName: room.playerNames[1] || 'Player 1',
          playerCount: count,
          started: room.started,
        }),
      });
    } catch {}
  }
  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return jsonResponse({ ok: false, error: 'Expected WebSocket upgrade' }, 426);
    }
    const url = new URL(request.url);
    const roomId = url.pathname.split('/').pop().toUpperCase();
    const playerName = (url.searchParams.get('name') || 'Player').slice(0, 24);
    const room = await this.getRoomData();
    room.roomId = roomId;

    const sockets = this.ctx.getWebSockets();
    const activePlayers = new Set(sockets.map((ws) => ws.deserializeAttachment()?.playerNumber).filter(Boolean));
    let playerNumber = null;
    if (!activePlayers.has(1)) playerNumber = 1;
    else if (!activePlayers.has(2)) playerNumber = 2;
    if (!playerNumber) return jsonResponse({ ok: false, error: 'Phòng đã đầy (2/2)!' }, 409);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerNumber, playerName });

    room.playerNames[playerNumber] = playerName;
    await this.saveRoomData(room);
    await this.syncLobby(room);

    server.send(JSON.stringify({ type: 'welcome', roomId, playerNumber, players: room.playerNames }));
    this.broadcast({ type: 'roomUpdate', players: room.playerNames });
    if (room.started && room.autoState) {
      server.send(JSON.stringify({
        type: 'fullStateSync',
        state: this.sanitizeForPlayer(room.autoState, playerNumber),
      }));
    }
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, rawMessage) {
    let msg;
    try { msg = JSON.parse(rawMessage); } catch { return; }
    const meta = ws.deserializeAttachment() || {};
    const player = meta.playerNumber;
    if (!player) return;
    const room = await this.getRoomData();

    if (msg.type === 'setDeck') {
      room.playerDecks[player] = msg.deck || {};
      await this.saveRoomData(room);
    } else if (msg.type === 'startGame') {
      if (player !== 1) return;
      if (!room.playerNames[1] || !room.playerNames[2]) {
        ws.send(JSON.stringify({ type: 'error', message: 'Cần đủ 2 người chơi để bắt đầu!' }));
        return;
      }
      room.started = true;
      room.autoState = null;
      await this.saveRoomData(room);
      await this.syncLobby(room);
      this.broadcast({
        type: 'autoMatchInit',
        playerDecks: room.playerDecks,
        playerNames: room.playerNames,
      });
    } else if (msg.type === 'autoActionRelay') {
      this.broadcast({ type: 'autoActionRelay', action: msg.action, fromPlayer: player });
    } else if (msg.type === 'syncFullState') {
      if (player !== 1 || !msg.state) return;
      room.autoState = msg.state;
      await this.saveRoomData(room);
      for (const sock of this.ctx.getWebSockets()) {
        const m = sock.deserializeAttachment() || {};
        if (!m.playerNumber) continue;
        try {
          sock.send(JSON.stringify({
            type: 'fullStateSync',
            state: this.sanitizeForPlayer(msg.state, m.playerNumber),
          }));
        } catch {}
      }
    } else if (msg.type === 'chat') {
      const text = String(msg.text || '').trim().slice(0, 200);
      if (text) this.broadcast({ type: 'chat', sender: room.playerNames[player] || 'P' + player, text });
    }
  }
  async webSocketClose(ws) {
    const meta = ws.deserializeAttachment() || {};
    const room = await this.getRoomData();
    if (meta.playerNumber) {
      room.playerNames[meta.playerNumber] = null;
      const remaining = this.ctx.getWebSockets().filter((s) => s !== ws);
      if (remaining.length === 0) {
        room.started = false;
        room.autoState = null;
      }
      await this.saveRoomData(room);
      await this.syncLobby(room);
      this.broadcast({ type: 'roomUpdate', players: room.playerNames });
      this.broadcast({ type: 'log', text: (meta.playerName || 'Người chơi') + ' đã rời phòng.' });
    }
  }
  sanitizeForPlayer(state, viewer) {
    const opp = viewer === 1 ? 2 : 1;
    const copy = JSON.parse(JSON.stringify(state));
    if (Array.isArray(copy.hands?.[opp])) copy.hands[opp] = copy.hands[opp].map(() => ({ hidden: true }));
    if (Array.isArray(copy.decks?.[opp])) copy.decks[opp] = { count: copy.decks[opp].length };
    if (Array.isArray(copy.scores?.[1])) copy.scores[1] = copy.scores[1].map(() => ({ hidden: true }));
    if (Array.isArray(copy.scores?.[2])) copy.scores[2] = copy.scores[2].map(() => ({ hidden: true }));
    if (copy.pendingPrompt && copy.pendingPrompt.player !== viewer && Array.isArray(copy.pendingPrompt.candidates)) {
      copy.pendingPrompt.candidates = [];
    }
    return copy;
  }
  broadcast(payload) {
    const str = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      try { ws.send(str); } catch {}
    }
  }
}
