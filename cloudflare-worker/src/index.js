/**
 * HAIKYU!! VOBACA!! BREAK — Free-Tier Cloudflare Workers + SQLite Durable Objects Backend
 * Pro Online Lobby & Waiting Room (Room Name, Public/Private, Password, Deck Sync, Ready Toggle,
 * Kick Guest, Pre-Match Chat, Zero Ghost Rooms) + WebSocket Hibernation API.
 */
import { DurableObject } from 'cloudflare:workers';
import { handleAccountRequest, getAuthUser, getAuthUserByToken, checkRateLimit, timingSafeEqualHex, getForceUpdateCheckAt } from './account-api.js';

const ALLOWED_ORIGINS = new Set([
  'https://ryuk1503.github.io',
  'http://tauri.localhost',
  'https://tauri.localhost',
  'tauri://localhost',
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
]);

function getCorsHeaders(request = null) {
  const origin = request?.headers?.get('Origin') || '';
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://ryuk1503.github.io';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  };
}

function jsonResponse(data, status = 200, request = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...getCorsHeaders(request) },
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
      return new Response(null, { status: 204, headers: getCorsHeaders(request) });
    }
    const respond = (data, status = 200) => jsonResponse(data, status, request);
    const url = new URL(request.url);
    if (url.pathname === '/api/health') {
      const forceUpdateCheckAt = await getForceUpdateCheckAt(env.DB);
      return respond({ ok: true, engine: 'haikyuu-vobaca-break-cf-free-v3-d1', forceUpdateCheckAt });
    }
    if (
      url.pathname.startsWith('/api/auth/') ||
      url.pathname.startsWith('/api/account/') ||
      url.pathname.startsWith('/api/shop/') ||
      url.pathname.startsWith('/api/admin/')
    ) {
      return handleAccountRequest(request, env, respond);
    }
    if (url.pathname === '/api/rooms') {
      if (url.searchParams.get('internal') === 'update') {
        return respond({ ok: false, error: 'Forbidden' }, 403);
      }
      if (request.method === 'DELETE' || url.searchParams.get('action') === 'clearAll') {
        const auth = env.DB ? await getAuthUser(request, env) : null;
        if (!auth || auth.user.role !== 'admin') {
          return respond({ ok: false, error: 'Chỉ quản trị viên mới được xóa toàn bộ phòng.' }, 403);
        }
      } else if (request.method === 'POST') {
        const auth = env.DB ? await getAuthUser(request, env) : null;
        if (!auth) {
          return respond({ ok: false, error: 'Vui lòng đăng nhập để tạo phòng Online.' }, 401);
        }
        const rl = await checkRateLimit(env.DB, `room_create:${auth.user.id}`, 15, 15 * 60 * 1000);
        if (!rl.allowed) {
          return respond({ ok: false, error: 'Bạn tạo phòng quá nhanh. Vui lòng thử lại sau ít phút.' }, 429);
        }
      }
      const lobbyStub = env.LOBBY.get(env.LOBBY.idFromName('global-lobby'));
      return lobbyStub.fetch(request);
    }
    if (url.pathname === '/ws/hub') {
      const lobbyStub = env.LOBBY.get(env.LOBBY.idFromName('global-lobby'));
      return lobbyStub.fetch(request);
    }
    const wsMatch = url.pathname.match(/^\/ws\/room\/([A-Z0-9]{4,8})$/i);
    if (wsMatch) {
      const roomId = wsMatch[1].toUpperCase();
      const roomStub = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(roomId));
      return roomStub.fetch(request);
    }
    return respond({ ok: true, message: 'HAIKYU!! VOBACA!! BREAK Cloudflare Worker v2 is live.' });
  },
};

export class LobbyDO extends DurableObject {
  getOnlineList(excludeWs = null) {
    const rank = { lobby: 1, room: 2, match: 3 };
    const byUser = new Map();
    for (const sock of this.ctx.getWebSockets()) {
      if (sock === excludeWs) continue;
      const m = sock.deserializeAttachment();
      if (!m?.authed || !m.userId) continue;
      const prev = byUser.get(m.userId);
      const st = m.status || 'lobby';
      if (!prev || (rank[st] || 1) >= (rank[prev.status] || 1)) {
        byUser.set(m.userId, {
          userId: m.userId,
          username: m.username,
          displayName: m.displayName,
          role: m.role || 'player',
          status: st,
          roomId: m.roomId || '',
        });
      }
    }
    return [...byUser.values()].sort((a, b) => {
      if (a.role === 'admin' && b.role !== 'admin') return -1;
      if (b.role === 'admin' && a.role !== 'admin') return 1;
      return String(a.displayName || a.username).localeCompare(String(b.displayName || b.username));
    });
  }

  broadcastHub(payload, excludeWs = null) {
    const str = JSON.stringify(payload);
    for (const sock of this.ctx.getWebSockets()) {
      if (sock === excludeWs) continue;
      const m = sock.deserializeAttachment();
      if (!m?.authed) continue;
      try { sock.send(str); } catch {}
    }
  }

  sendToUser(targetUserId, payload) {
    const str = JSON.stringify(payload);
    let sent = 0;
    for (const sock of this.ctx.getWebSockets()) {
      const m = sock.deserializeAttachment();
      if (!m?.authed || Number(m.userId) !== Number(targetUserId)) continue;
      try { sock.send(str); sent += 1; } catch {}
    }
    return sent;
  }

  async webSocketMessage(ws, rawMessage) {
    if (typeof rawMessage !== 'string' || rawMessage.length > 16384) return;
    let msg;
    try { msg = JSON.parse(rawMessage); } catch { return; }
    const meta = ws.deserializeAttachment() || {};
    const now = Date.now();

    if (!meta.authed) {
      if (msg.type !== 'auth') return;
      const auth = await getAuthUserByToken(msg.token, this.env);
      if (!auth?.user) {
        try {
          ws.send(JSON.stringify({ type: 'hubError', code: 'UNAUTH', message: 'Phiên đăng nhập không hợp lệ.' }));
          ws.close(4001, 'Unauthorized');
        } catch {}
        return;
      }
      const u = auth.user;
      const nextMeta = {
        authed: true,
        userId: u.id,
        username: u.username,
        displayName: u.displayName || u.username,
        role: u.role || 'player',
        status: ['lobby', 'room', 'match'].includes(msg.status) ? msg.status : 'lobby',
        roomId: String(msg.roomId || '').slice(0, 10),
        msgTimes: [],
        inviteTimes: [],
        shareTime: 0,
      };
      ws.serializeAttachment(nextMeta);
      const chatHistory = (await this.ctx.storage.get('chatHistory')) || [];
      const online = this.getOnlineList();
      try {
        ws.send(JSON.stringify({
          type: 'hubWelcome',
          self: { userId: u.id, username: u.username, displayName: nextMeta.displayName, role: nextMeta.role },
          messages: chatHistory.slice(-50),
          online,
        }));
      } catch {}
      this.broadcastHub({ type: 'onlineList', online }, ws);
      return;
    }

    if (msg.type === 'ping') {
      try { ws.send(JSON.stringify({ type: 'pong', ts: now })); } catch {}
      return;
    }

    if (msg.type === 'status') {
      const nextStatus = ['lobby', 'room', 'match'].includes(msg.status) ? msg.status : 'lobby';
      const nextRoom = String(msg.roomId || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      const nextName = typeof msg.displayName === 'string' && msg.displayName.trim()
        ? msg.displayName.trim().slice(0, 24)
        : meta.displayName;
      if (meta.status !== nextStatus || meta.roomId !== nextRoom || meta.displayName !== nextName) {
        meta.status = nextStatus;
        meta.roomId = nextRoom;
        meta.displayName = nextName;
        ws.serializeAttachment(meta);
        this.broadcastHub({ type: 'onlineList', online: this.getOnlineList() });
      }
      return;
    }

    if (msg.type === 'chat') {
      const recent = (Array.isArray(meta.msgTimes) ? meta.msgTimes : []).filter((t) => now - t < 10000);
      if (recent.length >= 5) {
        try { ws.send(JSON.stringify({ type: 'hubError', message: 'Bạn nhắn hơi nhanh, chờ vài giây rồi thử lại.' })); } catch {}
        return;
      }
      const text = String(msg.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      if (!text) return;
      recent.push(now);
      meta.msgTimes = recent;
      ws.serializeAttachment(meta);

      const chatHistory = (await this.ctx.storage.get('chatHistory')) || [];
      let replyTo = null;
      if (msg.replyToId) {
        const ref = chatHistory.find((m) => m.id === String(msg.replyToId));
        if (ref) {
          replyTo = {
            id: ref.id,
            displayName: ref.displayName || ref.username || 'Player',
            text: ref.kind === 'room'
              ? `[Phòng #${ref.roomId}] ${ref.roomName || ''}`.trim()
              : String(ref.text || '').slice(0, 90),
          };
        }
      }

      const entry = {
        id: `m_${now}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'chat',
        userId: meta.userId,
        username: meta.username,
        displayName: meta.displayName,
        role: meta.role,
        text,
        replyTo,
        ts: now,
      };
      chatHistory.push(entry);
      if (chatHistory.length > 50) chatHistory.splice(0, chatHistory.length - 50);
      await this.ctx.storage.put('chatHistory', chatHistory);
      this.broadcastHub({ type: 'chatMsg', msg: entry });
      return;
    }

    if (msg.type === 'shareRoom') {
      if (now - (Number(meta.shareTime) || 0) < 15000) {
        try { ws.send(JSON.stringify({ type: 'hubError', message: 'Vui lòng chờ 15 giây giữa mỗi lần rủ lên Sảnh Chat.' })); } catch {}
        return;
      }
      const roomId = String(msg.roomId || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      if (!roomId) return;
      const roomName = String(msg.roomName || `Phòng của ${meta.displayName}`).trim().slice(0, 36);
      meta.shareTime = now;
      ws.serializeAttachment(meta);

      const entry = {
        id: `r_${now}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'room',
        userId: meta.userId,
        username: meta.username,
        displayName: meta.displayName,
        role: meta.role,
        roomId,
        roomName,
        hasPassword: Boolean(msg.hasPassword),
        ts: now,
      };
      const chatHistory = (await this.ctx.storage.get('chatHistory')) || [];
      chatHistory.push(entry);
      if (chatHistory.length > 50) chatHistory.splice(0, chatHistory.length - 50);
      await this.ctx.storage.put('chatHistory', chatHistory);
      this.broadcastHub({ type: 'chatMsg', msg: entry });
      return;
    }

    if (msg.type === 'invite') {
      const targetUserId = Number(msg.targetUserId);
      if (!targetUserId || targetUserId === Number(meta.userId)) return;
      const recentInv = (Array.isArray(meta.inviteTimes) ? meta.inviteTimes : []).filter((t) => now - t < 15000);
      if (recentInv.length >= 2) {
        try { ws.send(JSON.stringify({ type: 'hubError', message: 'Vui lòng chờ vài giây trước khi gửi lời mời tiếp.' })); } catch {}
        return;
      }
      const online = this.getOnlineList();
      const target = online.find((u) => Number(u.userId) === targetUserId);
      if (!target) {
        try { ws.send(JSON.stringify({ type: 'hubError', message: 'Người chơi này hiện không trực tuyến.' })); } catch {}
        return;
      }
      if (target.status === 'match') {
        try { ws.send(JSON.stringify({ type: 'hubError', message: `${target.displayName} đang trong trận đấu.` })); } catch {}
        return;
      }
      const roomId = String(msg.roomId || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      if (!roomId) return;
      const roomName = String(msg.roomName || `Phòng của ${meta.displayName}`).trim().slice(0, 36);
      const password = String(msg.password || '').trim().slice(0, 20);

      recentInv.push(now);
      meta.inviteTimes = recentInv;
      ws.serializeAttachment(meta);

      const inviteId = `inv_${now}_${Math.random().toString(36).slice(2, 6)}`;
      const sent = this.sendToUser(targetUserId, {
        type: 'matchInvite',
        inviteId,
        fromUserId: meta.userId,
        fromUsername: meta.username,
        fromName: meta.displayName,
        roomId,
        roomName,
        password,
        expiresAt: now + 30000,
      });
      if (sent > 0) {
        try { ws.send(JSON.stringify({ type: 'inviteSent', targetUserId, targetName: target.displayName })); } catch {}
      } else {
        try { ws.send(JSON.stringify({ type: 'hubError', message: 'Không gửi được lời mời.' })); } catch {}
      }
      return;
    }

    if (msg.type === 'inviteDecline') {
      const fromUserId = Number(msg.fromUserId);
      if (!fromUserId) return;
      this.sendToUser(fromUserId, {
        type: 'inviteDeclined',
        byName: meta.displayName || meta.username,
      });
      return;
    }

    if (msg.type === 'editMsg') {
      const msgId = String(msg.msgId || '');
      const text = String(msg.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      if (!msgId || !text) return;
      const chatHistory = (await this.ctx.storage.get('chatHistory')) || [];
      const target = chatHistory.find((m) => m.id === msgId);
      if (!target || target.kind !== 'chat' || Number(target.userId) !== Number(meta.userId)) return;
      target.text = text;
      target.editedAt = now;
      await this.ctx.storage.put('chatHistory', chatHistory);
      this.broadcastHub({ type: 'chatEdited', msgId, text, editedAt: now });
      return;
    }

    if (msg.type === 'deleteMsg' || msg.type === 'adminDeleteMsg') {
      const msgId = String(msg.msgId || '');
      if (!msgId) return;
      const chatHistory = (await this.ctx.storage.get('chatHistory')) || [];
      const target = chatHistory.find((m) => m.id === msgId);
      if (!target) return;
      const canDelete = Number(target.userId) === Number(meta.userId) || meta.role === 'admin';
      if (!canDelete) return;
      const next = chatHistory.filter((m) => m.id !== msgId);
      await this.ctx.storage.put('chatHistory', next);
      this.broadcastHub({ type: 'chatDeleted', msgId });
      return;
    }
  }

  async webSocketClose(ws) {
    const meta = ws.deserializeAttachment() || {};
    if (meta.authed) {
      this.broadcastHub({ type: 'onlineList', online: this.getOnlineList(ws) }, ws);
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/ws/hub') {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return jsonResponse({ ok: false, error: 'Expected WebSocket upgrade' }, 426, request);
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ authed: false, userId: null, username: '', displayName: '', role: 'player', status: 'lobby', roomId: '' });
      return new Response(null, { status: 101, webSocket: client });
    }
    const rooms = (await this.ctx.storage.get('rooms')) || {};
    const now = Date.now();

    const respond = (data, status = 200) => jsonResponse(data, status, request);

    // Clear all rooms endpoint (DELETE /api/rooms or POST /api/rooms?action=clearAll)
    if (request.method === 'DELETE' || url.searchParams.get('action') === 'clearAll') {
      const count = Object.keys(rooms).length;
      await this.ctx.storage.put('rooms', {});
      return respond({ ok: true, cleared: count });
    }

    // Prune stale rooms (> 30 min without activity, empty, or already started)
    let changed = false;
    for (const [id, info] of Object.entries(rooms)) {
      if (now - info.updatedAt > 30 * 60 * 1000 || info.playerCount <= 0 || info.started) {
        delete rooms[id];
        changed = true;
      }
    }
    if (changed) await this.ctx.storage.put('rooms', rooms);

    if (request.method === 'GET') {
      const openRooms = Object.values(rooms)
        .filter((r) => !r.started && r.playerCount > 0 && r.playerCount < 2 && !r.isPrivate)
        .sort((a, b) => b.createdAt - a.createdAt);
      return respond({ ok: true, rooms: openRooms });
    }

    if (request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      if (url.searchParams.get('internal') === 'update') {
        const { roomId, roomName, hostName, isPrivate, hasPassword, playerCount, started } = body;
        if (!playerCount || started) {
          delete rooms[roomId];
        } else {
          rooms[roomId] = {
            roomId,
            roomName: roomName || rooms[roomId]?.roomName || `Phòng của ${hostName || 'Player 1'}`,
            hostName: hostName || rooms[roomId]?.hostName || 'Player 1',
            isPrivate: Boolean(isPrivate),
            hasPassword: Boolean(hasPassword),
            playerCount,
            started: Boolean(started),
            createdAt: rooms[roomId]?.createdAt || now,
            updatedAt: now,
          };
        }
        await this.ctx.storage.put('rooms', rooms);
        return respond({ ok: true });
      }

      const hostName = String(body.hostName || 'Player 1').trim().slice(0, 24) || 'Player 1';
      const roomName = String(body.roomName || `Phòng của ${hostName}`).trim().slice(0, 36) || `Phòng của ${hostName}`;
      const isPrivate = Boolean(body.isPrivate);
      const password = String(body.password || '').trim().slice(0, 20);
      const roomId = randomRoomCode();

      // Pre-seed room settings in GameRoomDO immediately
      try {
        const roomStub = this.env.GAME_ROOM.get(this.env.GAME_ROOM.idFromName(roomId));
        await roomStub.fetch(`https://room.internal/init`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId, roomName, hostName, isPrivate, password }),
        });
      } catch {}

      rooms[roomId] = {
        roomId,
        roomName,
        hostName,
        isPrivate,
        hasPassword: Boolean(password),
        playerCount: 1,
        started: false,
        createdAt: now,
        updatedAt: now,
      };
      await this.ctx.storage.put('rooms', rooms);
      return respond({ ok: true, roomId, roomName, isPrivate, hasPassword: Boolean(password) });
    }

    return respond({ ok: false, error: 'Method not allowed' }, 405);
  }
}

export class GameRoomDO extends DurableObject {
  async getRoomData() {
    return (await this.ctx.storage.get('room')) || {
      roomId: '',
      roomName: '',
      isPrivate: false,
      password: '',
      playerNames: { 1: null, 2: null },
      playerDeckNames: { 1: '', 2: '' },
      playerDecks: { 1: null, 2: null },
      playerReady: { 1: true, 2: false },
      started: false,
      autoState: null,
    };
  }
  async saveRoomData(room) {
    await this.ctx.storage.put('room', room);
  }
  roomSnapshot(room) {
    return {
      roomId: room.roomId,
      roomName: room.roomName || `Phòng #${room.roomId}`,
      isPrivate: Boolean(room.isPrivate),
      hasPassword: Boolean(room.password),
      players: room.playerNames,
      deckNames: room.playerDeckNames || { 1: '', 2: '' },
      ready: room.playerReady || { 1: true, 2: false },
      started: Boolean(room.started),
    };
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
          roomName: room.roomName,
          hostName: room.playerNames[1] || 'Player 1',
          isPrivate: Boolean(room.isPrivate),
          hasPassword: Boolean(room.password),
          playerCount: count,
          started: room.started,
        }),
      });
    } catch {}
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/init') {
      const body = await request.json().catch(() => ({}));
      const room = await this.getRoomData();
      room.roomId = body.roomId || room.roomId;
      room.roomName = String(body.roomName || '').slice(0, 36);
      room.isPrivate = Boolean(body.isPrivate);
      room.password = String(body.password || '').slice(0, 20);
      room.playerNames = { 1: null, 2: null };
      room.playerDeckNames = { 1: '', 2: '' };
      room.playerDecks = { 1: null, 2: null };
      room.playerReady = { 1: true, 2: false };
      room.started = false;
      room.autoState = null;
      await this.saveRoomData(room);
      return jsonResponse({ ok: true }, 200, request);
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return jsonResponse({ ok: false, error: 'Expected WebSocket upgrade' }, 426, request);
    }

    const roomId = url.pathname.split('/').pop().toUpperCase();
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ joined: false, roomId, playerNumber: null, playerName: '', msgTimes: [] });
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, rawMessage) {
    if (typeof rawMessage !== 'string' || rawMessage.length > 524288) return;
    let msg;
    try { msg = JSON.parse(rawMessage); } catch { return; }
    const meta = ws.deserializeAttachment() || {};

    // Per-socket sliding-window rate limit (max 35 messages / 5 seconds)
    const now = Date.now();
    const recent = (Array.isArray(meta.msgTimes) ? meta.msgTimes : []).filter((t) => now - t < 5000);
    if (recent.length >= 35) return;
    recent.push(now);
    meta.msgTimes = recent;

    // First message MUST be `join` with { name, password } (password is NEVER sent in URL query string!)
    if (!meta.joined) {
      if (msg.type !== 'join') return;
      const room = await this.getRoomData();
      if (!room.roomId) room.roomId = meta.roomId || '';
      const playerName = String(msg.name || 'Player').trim().slice(0, 24) || 'Player';
      const passAttempt = String(msg.password || '').trim().slice(0, 20);

      const sockets = this.ctx.getWebSockets();
      const activePlayers = new Set(
        sockets.map((s) => s.deserializeAttachment()).filter((m) => m?.joined && m.playerNumber).map((m) => m.playerNumber)
      );
      let playerNumber = null;
      if (!activePlayers.has(1)) playerNumber = 1;
      else if (!activePlayers.has(2)) playerNumber = 2;

      if (!playerNumber) {
        try {
          ws.send(JSON.stringify({ type: 'error', code: 'ROOM_FULL', message: 'Phòng đã đầy (2/2)!' }));
          ws.close(4004, 'Room full');
        } catch {}
        return;
      }

      if (playerNumber === 2 && room.password && !timingSafeEqualHex(passAttempt, String(room.password))) {
        try {
          ws.send(JSON.stringify({ type: 'error', code: 'WRONG_PASSWORD', message: 'Sai mật khẩu phòng!' }));
          ws.close(4003, 'Wrong password');
        } catch {}
        return;
      }

      ws.serializeAttachment({ joined: true, roomId: room.roomId, playerNumber, playerName, msgTimes: recent });
      room.playerNames[playerNumber] = playerName;
      if (!room.roomName && playerNumber === 1) room.roomName = `Phòng của ${playerName}`;
      if (!room.playerReady) room.playerReady = { 1: true, 2: false };
      room.playerReady[playerNumber] = playerNumber === 1;
      await this.saveRoomData(room);
      await this.syncLobby(room);

      const snap = this.roomSnapshot(room);
      ws.send(JSON.stringify({ type: 'welcome', playerNumber, ...snap }));
      this.broadcast({ type: 'roomUpdate', ...snap });
      this.broadcast({ type: 'lobbySystem', text: `${playerName} đã vào phòng.` });

      if (room.started && room.autoState) {
        ws.send(JSON.stringify({
          type: 'fullStateSync',
          state: playerNumber === 1 ? room.autoState : this.sanitizeForPlayer(room.autoState, playerNumber),
        }));
      }
      return;
    }

    ws.serializeAttachment(meta);
    const player = meta.playerNumber;
    if (!player) return;
    const room = await this.getRoomData();
    if (!room.playerDeckNames) room.playerDeckNames = { 1: '', 2: '' };
    if (!room.playerReady) room.playerReady = { 1: true, 2: false };

    if (msg.type === 'setDeck') {
      room.playerDecks[player] = msg.deck || {};
      room.playerDeckNames[player] = String(msg.deckName || '').slice(0, 48);
      await this.saveRoomData(room);
      this.broadcast({ type: 'roomUpdate', ...this.roomSnapshot(room) });
    } else if (msg.type === 'setReady') {
      if (player === 1) room.playerReady[1] = true;
      else room.playerReady[2] = Boolean(msg.ready);
      await this.saveRoomData(room);
      this.broadcast({ type: 'roomUpdate', ...this.roomSnapshot(room) });
    } else if (msg.type === 'kickGuest') {
      if (player !== 1) return;
      for (const sock of this.ctx.getWebSockets()) {
        const m = sock.deserializeAttachment() || {};
        if (m.joined && m.playerNumber === 2) {
          try {
            sock.send(JSON.stringify({ type: 'kicked', message: 'Bạn đã bị chủ phòng mời ra khỏi phòng.' }));
            sock.close(4001, 'Kicked by host');
          } catch {}
        }
      }
      room.playerNames[2] = null;
      room.playerDecks[2] = null;
      room.playerDeckNames[2] = '';
      room.playerReady[2] = false;
      await this.saveRoomData(room);
      await this.syncLobby(room);
      this.broadcast({ type: 'roomUpdate', ...this.roomSnapshot(room) });
      this.broadcast({ type: 'lobbySystem', text: 'Chủ phòng đã mời đối thủ ra khỏi phòng.' });
    } else if (msg.type === 'startGame') {
      if (player !== 1) return;
      if (!room.playerNames[1] || !room.playerNames[2]) {
        ws.send(JSON.stringify({ type: 'error', message: 'Cần đủ 2 người chơi để bắt đầu!' }));
        return;
      }
      if (!room.playerReady[2]) {
        ws.send(JSON.stringify({ type: 'error', message: 'Đối thủ chưa bấm Sẵn sàng!' }));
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
        coinGuesser: Math.random() < 0.5 ? 1 : 2,
      });
    } else if (msg.type === 'autoActionRelay') {
      this.broadcast({ type: 'autoActionRelay', action: msg.action, fromPlayer: player });
    } else if (msg.type === 'syncFullState') {
      if (player !== 1 || !msg.state) return;
      room.autoState = msg.state;
      await this.saveRoomData(room);
      for (const sock of this.ctx.getWebSockets()) {
        const m = sock.deserializeAttachment() || {};
        if (!m.joined || !m.playerNumber || m.playerNumber === 1) continue;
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
    if (!meta.joined || !meta.playerNumber) return;
    const room = await this.getRoomData();
    if (meta.playerNumber) {
      room.playerNames[meta.playerNumber] = null;
      if (room.playerDeckNames) room.playerDeckNames[meta.playerNumber] = '';
      if (room.playerReady) room.playerReady[meta.playerNumber] = meta.playerNumber === 1;
      const remaining = this.ctx.getWebSockets().filter((s) => s !== ws && s.deserializeAttachment()?.joined);
      // If host leaves while waiting (not yet started), close the room cleanly!
      if (meta.playerNumber === 1 && !room.started && remaining.length > 0) {
        for (const s of remaining) {
          try {
            s.send(JSON.stringify({ type: 'roomClosed', message: 'Chủ phòng đã rời đi, phòng đã đóng.' }));
            s.close(4002, 'Host left');
          } catch {}
        }
        room.playerNames = { 1: null, 2: null };
        room.playerDecks = { 1: null, 2: null };
        room.playerDeckNames = { 1: '', 2: '' };
        room.playerReady = { 1: true, 2: false };
      } else if (remaining.length === 0) {
        room.started = false;
        room.autoState = null;
      }
      await this.saveRoomData(room);
      await this.syncLobby(room);
      this.broadcast({ type: 'roomUpdate', ...this.roomSnapshot(room) });
      this.broadcast({ type: 'lobbySystem', text: (meta.playerName || 'Người chơi') + ' đã rời phòng.' });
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
    const scrubPrompt = (pr) => {
      if (!pr) return;
      if (pr.simultaneous && pr.candidatesByPlayer) {
        pr.candidatesByPlayer = { [viewer]: pr.candidatesByPlayer[viewer] || [] };
        return;
      }
      if (pr.player === viewer) return;
      if (Array.isArray(pr.candidates)) pr.candidates = [];
      if (Array.isArray(pr.areaTabs)) pr.areaTabs = [];
    };
    scrubPrompt(copy.pendingPrompt);
    if (Array.isArray(copy.promptQueue)) copy.promptQueue.forEach(scrubPrompt);
    return copy;
  }
  broadcast(payload) {
    const str = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      const m = ws.deserializeAttachment();
      if (!m?.joined) continue;
      try { ws.send(str); } catch {}
    }
  }
}
