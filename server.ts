import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { WebSocket, WebSocketServer } from 'ws';

dotenv.config();

type AttendanceStatus = 'Full Day' | 'Half Day' | 'Off';
type ShiftOption = 'Morning' | 'Evening' | 'Both';

interface PublicUserAccount {
  email: string;
  fullName: string;
  salaryPerDay: number;
  morningShift: string;
  eveningShift: string;
  morningStart: string;
  morningEnd: string;
  eveningStart: string;
  eveningEnd: string;
  currencySymbol: string;
  trackingStartDate: string;
  createdAt: string;
}

interface StoredUserAccount extends PublicUserAccount {
  passwordHash: string;
}

interface AttendanceEntry {
  date: string;
  status: AttendanceStatus;
  shift: ShiftOption | null;
  note: string;
  updatedAt: string;
}

interface StoreState {
  users: Record<string, StoredUserAccount>;
  entries: Record<string, AttendanceEntry[]>;
  adminPasswordHash: string;
  adminEpoch: number;
  userEpochs: Record<string, number>;
}

interface TokenPayload {
  role: 'user' | 'admin';
  email?: string;
  epoch: number;
  iat: number;
  exp: number;
}

const PORT = Number(process.env.PORT) || 3000;
const STORE_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(STORE_DIR, 'shiftledger-store.json');
const TOKEN_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const USER_SESSION_COOKIE = 'sl_user_session';
const USER_SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function verifyAdminPasscode(plain: string, state: StoreState): boolean {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    const a = Buffer.from(plain, 'utf8');
    const b = Buffer.from(envPasscode, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  return verifyPassword(plain, state.adminPasswordHash);
}

function signToken(payload: Omit<TokenPayload, 'iat' | 'exp'>): string {
  const now = Date.now();
  const fullPayload: TokenPayload = {
    ...payload,
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  try {
    const expectedSig = crypto
      .createHmac('sha256', TOKEN_SECRET)
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as TokenPayload;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function createInitialStore(): StoreState {
  return {
    users: {},
    entries: {},
    adminPasswordHash: hashPassword('12345'),
    adminEpoch: 1,
    userEpochs: {},
  };
}

function loadStore(): StoreState {
  fs.mkdirSync(STORE_DIR, { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    const fresh = createInitialStore();
    saveStore(fresh);
    return fresh;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreState>;
    const fresh = createInitialStore();
    return {
      users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
      entries:
        parsed.entries && typeof parsed.entries === 'object' ? parsed.entries : {},
      adminPasswordHash:
        typeof parsed.adminPasswordHash === 'string' &&
        parsed.adminPasswordHash.includes(':')
          ? parsed.adminPasswordHash
          : fresh.adminPasswordHash,
      adminEpoch:
        typeof parsed.adminEpoch === 'number' && parsed.adminEpoch >= 1
          ? parsed.adminEpoch
          : 1,
      userEpochs:
        parsed.userEpochs && typeof parsed.userEpochs === 'object'
          ? parsed.userEpochs
          : {},
    };
  } catch {
    const fresh = createInitialStore();
    saveStore(fresh);
    return fresh;
  }
}

function saveStore(state: StoreState): void {
  fs.mkdirSync(STORE_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_PATH);
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return (
    email.length >= 3 &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

function isValidDateISO(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date);
}

function isValidStatus(status: unknown): status is AttendanceStatus {
  return status === 'Full Day' || status === 'Half Day' || status === 'Off';
}

function isValidShift(shift: unknown): shift is ShiftOption {
  return shift === 'Morning' || shift === 'Evening' || shift === 'Both';
}

function toPublicUser(user: StoredUserAccount): PublicUserAccount {
  const { passwordHash: _removed, ...rest } = user;
  return rest;
}

function getSortedEntries(entries: AttendanceEntry[] | undefined): AttendanceEntry[] {
  if (!Array.isArray(entries)) return [];
  return [...entries].sort((a, b) => b.date.localeCompare(a.date));
}

function getPublicUsersWithEntries(
  state: StoreState
): Array<{ user: PublicUserAccount; entries: AttendanceEntry[] }> {
  return Object.values(state.users)
    .map((u) => ({
      user: toPublicUser(u),
      entries: getSortedEntries(state.entries[u.email]),
    }))
    .sort((a, b) => a.user.fullName.localeCompare(b.user.fullName));
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawValue);
    } catch {
      result[key] = rawValue;
    }
  }
  return result;
}

function setUserSessionCookie(res: Response, token: string): void {
  res.append(
    'Set-Cookie',
    `${USER_SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=${USER_SESSION_MAX_AGE_SEC}`
  );
}

function clearUserSessionCookie(res: Response): void {
  res.append(
    'Set-Cookie',
    `${USER_SESSION_COOKIE}=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=0`
  );
}

function isSameOriginOrCustomHeader(req: Request): boolean {
  const requestedWith = req.headers['x-requested-with'];
  if (typeof requestedWith === 'string' && requestedWith === 'ShiftLedger') {
    return true;
  }
  const originHeader = req.headers.origin;
  if (typeof originHeader !== 'string' || !originHeader) {
    return false;
  }
  try {
    const originHost = new URL(originHeader).host.toLowerCase();
    const forwardedHost =
      typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim().toLowerCase()
        : '';
    const hostHeader =
      typeof req.headers.host === 'string' ? req.headers.host.trim().toLowerCase() : '';
    return Boolean(
      originHost && (originHost === forwardedHost || originHost === hostHeader)
    );
  } catch {
    return false;
  }
}

async function startServer() {
  const state = loadStore();
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '/', 'http://localhost');
      if (reqUrl.pathname === '/ws') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  const adminSockets = new Set<WebSocket>();
  const userSockets = new Map<string, Set<WebSocket>>();

  function sendWs(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcastAdminSync(): void {
    const payload = {
      type: 'admin:sync',
      users: getPublicUsersWithEntries(state),
    };
    for (const client of adminSockets) {
      sendWs(client, payload);
    }
  }

  function broadcastAdminLocked(): void {
    const payload = {
      type: 'admin:locked',
      epoch: state.adminEpoch,
    };
    for (const client of adminSockets) {
      sendWs(client, payload);
    }
    adminSockets.clear();
  }

  function broadcastUserEntries(email: string): void {
    const sockets = userSockets.get(email);
    if (!sockets) return;
    const payload = {
      type: 'user:entries',
      entries: getSortedEntries(state.entries[email]),
    };
    for (const client of sockets) {
      sendWs(client, payload);
    }
  }

  function broadcastUserDeleted(email: string): void {
    const sockets = userSockets.get(email);
    if (!sockets) return;
    const payload = { type: 'user:deleted', email };
    for (const client of sockets) {
      sendWs(client, payload);
    }
    userSockets.delete(email);
  }

  function removeSocketFromAll(ws: WebSocket): void {
    adminSockets.delete(ws);
    for (const [email, set] of userSockets.entries()) {
      set.delete(ws);
      if (set.size === 0) {
        userSockets.delete(email);
      }
    }
  }

  wss.on('connection', (ws: WebSocket) => {
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type?: string;
          token?: string;
        };
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'auth:admin') {
          const payload = msg.token ? verifyToken(msg.token) : null;
          if (
            !payload ||
            payload.role !== 'admin' ||
            payload.epoch !== state.adminEpoch
          ) {
            adminSockets.delete(ws);
            sendWs(ws, { type: 'admin:locked' });
            return;
          }
          adminSockets.add(ws);
          sendWs(ws, {
            type: 'admin:sync',
            users: getPublicUsersWithEntries(state),
          });
        } else if (msg.type === 'auth:user') {
          const payload = msg.token ? verifyToken(msg.token) : null;
          const email = payload?.email ? normalizeEmail(payload.email) : '';
          const user = email ? state.users[email] : undefined;
          const currentEpoch = email ? (state.userEpochs[email] ?? 1) : -1;
          if (
            !payload ||
            payload.role !== 'user' ||
            !user ||
            payload.epoch !== currentEpoch
          ) {
            sendWs(ws, { type: 'user:unauthorized' });
            return;
          }
          let set = userSockets.get(email);
          if (!set) {
            set = new Set<WebSocket>();
            userSockets.set(email, set);
          }
          set.add(ws);
          sendWs(ws, {
            type: 'user:sync',
            user: toPublicUser(user),
            entries: getSortedEntries(state.entries[email]),
          });
        } else if (msg.type === 'auth:logout') {
          removeSocketFromAll(ws);
        }
      } catch {
        // ignore malformed WebSocket frames
      }
    });

    ws.on('close', () => {
      removeSocketFromAll(ws);
    });
  });

  // Auth middleware helpers
  function requireUser(
    req: Request & { authUser?: StoredUserAccount; authToken?: string },
    res: Response,
    next: NextFunction
  ) {
    const bearerToken = extractBearerToken(req);
    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[USER_SESSION_COOKIE] || null;
    const authSource = bearerToken ? 'bearer' : cookieToken ? 'cookie' : null;
    const token = bearerToken || cookieToken;

    if (
      authSource === 'cookie' &&
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase()) &&
      !isSameOriginOrCustomHeader(req)
    ) {
      res.status(403).json({ error: 'Cross-site request blocked.' });
      return;
    }

    const payload = token ? verifyToken(token) : null;
    if (!payload || payload.role !== 'user' || !payload.email) {
      if (authSource === 'cookie') {
        clearUserSessionCookie(res);
      }
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const email = normalizeEmail(payload.email);
    const user = state.users[email];
    const currentEpoch = state.userEpochs[email] ?? 1;
    if (!user || payload.epoch !== currentEpoch) {
      if (authSource === 'cookie') {
        clearUserSessionCookie(res);
      }
      res.status(401).json({ error: 'Session expired or account removed.' });
      return;
    }
    req.authUser = user;
    req.authToken = token || undefined;
    next();
  }

  function requireAdmin(req: Request, res: Response, next: NextFunction) {
    const token = extractBearerToken(req);
    const payload = token ? verifyToken(token) : null;
    if (
      !payload ||
      payload.role !== 'admin' ||
      payload.epoch !== state.adminEpoch
    ) {
      res.status(401).json({ error: 'Admin panel is locked.' });
      return;
    }
    next();
  }

  // --- Regular User Routes ---
  app.post('/api/auth/signup', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const fullName =
      typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 100) : '';
    const email =
      typeof body.email === 'string' ? normalizeEmail(body.email) : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const salaryPerDay = Number(body.salaryPerDay);
    const currencySymbol =
      typeof body.currencySymbol === 'string' &&
      body.currencySymbol.trim().length >= 1 &&
      body.currencySymbol.trim().length <= 4
        ? body.currencySymbol.trim()
        : '$';
    const morningStart =
      typeof body.morningStart === 'string' ? body.morningStart.slice(0, 10) : '';
    const morningEnd =
      typeof body.morningEnd === 'string' ? body.morningEnd.slice(0, 10) : '';
    const eveningStart =
      typeof body.eveningStart === 'string' ? body.eveningStart.slice(0, 10) : '';
    const eveningEnd =
      typeof body.eveningEnd === 'string' ? body.eveningEnd.slice(0, 10) : '';
    const morningShift =
      typeof body.morningShift === 'string' ? body.morningShift.slice(0, 40) : '';
    const eveningShift =
      typeof body.eveningShift === 'string' ? body.eveningShift.slice(0, 40) : '';
    const trackingStartDate =
      typeof body.trackingStartDate === 'string' &&
      isValidDateISO(body.trackingStartDate)
        ? body.trackingStartDate
        : new Date().toISOString().slice(0, 10);

    if (!fullName) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 4 || password.length > 128) {
      res
        .status(400)
        .json({ error: 'Password must be between 4 and 128 characters.' });
      return;
    }
    if (
      !Number.isFinite(salaryPerDay) ||
      salaryPerDay <= 0 ||
      salaryPerDay > 10_000_000
    ) {
      res
        .status(400)
        .json({ error: 'Salary per day must be a positive number.' });
      return;
    }
    if (!morningStart || !morningEnd || !eveningStart || !eveningEnd) {
      res
        .status(400)
        .json({ error: 'Please specify both Morning and Evening shift timings.' });
      return;
    }

    if (state.users[email]) {
      res
        .status(409)
        .json({ error: 'An account with this email already exists. Please log in instead.' });
      return;
    }

    const newUser: StoredUserAccount = {
      email,
      fullName,
      passwordHash: hashPassword(password),
      salaryPerDay,
      morningStart,
      morningEnd,
      eveningStart,
      eveningEnd,
      morningShift,
      eveningShift,
      currencySymbol,
      trackingStartDate,
      createdAt: new Date().toISOString(),
    };

    state.users[email] = newUser;
    state.entries[email] = [];
    state.userEpochs[email] = 1;
    saveStore(state);
    broadcastAdminSync();

    const token = signToken({ role: 'user', email, epoch: 1 });
    setUserSessionCookie(res, token);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({
      token,
      user: toPublicUser(newUser),
      entries: [],
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const email =
      typeof body.email === 'string' ? normalizeEmail(body.email) : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email) {
      res.status(400).json({ error: 'Please enter your email address.' });
      return;
    }

    const existing = state.users[email];
    if (!existing) {
      res
        .status(404)
        .json({ error: 'No account found for that email address. Please sign up first.' });
      return;
    }

    if (!verifyPassword(password, existing.passwordHash)) {
      res.status(401).json({ error: 'Incorrect password. Please try again.' });
      return;
    }

    const epoch = state.userEpochs[email] ?? 1;
    const token = signToken({ role: 'user', email, epoch });
    setUserSessionCookie(res, token);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      token,
      user: toPublicUser(existing),
      entries: getSortedEntries(state.entries[email]),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[USER_SESSION_COOKIE] && !isSameOriginOrCustomHeader(req)) {
      res.status(403).json({ error: 'Cross-site request blocked.' });
      return;
    }
    clearUserSessionCookie(res);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ loggedOut: true });
  });

  app.get(
    '/api/me',
    requireUser,
    (req: Request & { authUser?: StoredUserAccount }, res: Response) => {
      const user = req.authUser!;
      const epoch = state.userEpochs[user.email] ?? 1;
      const refreshedToken = signToken({
        role: 'user',
        email: user.email,
        epoch,
      });
      setUserSessionCookie(res, refreshedToken);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        token: refreshedToken,
        user: toPublicUser(user),
        entries: getSortedEntries(state.entries[user.email]),
      });
    }
  );

  app.put(
    '/api/me',
    requireUser,
    (req: Request & { authUser?: StoredUserAccount }, res: Response) => {
      const current = req.authUser!;
      const body = req.body as Record<string, unknown>;

      const fullName =
        typeof body.fullName === 'string'
          ? body.fullName.trim().slice(0, 100)
          : current.fullName;
      const salaryPerDay =
        body.salaryPerDay !== undefined
          ? Number(body.salaryPerDay)
          : current.salaryPerDay;
      const currencySymbol =
        typeof body.currencySymbol === 'string' &&
        body.currencySymbol.trim().length >= 1 &&
        body.currencySymbol.trim().length <= 4
          ? body.currencySymbol.trim()
          : current.currencySymbol;
      const morningStart =
        typeof body.morningStart === 'string'
          ? body.morningStart.slice(0, 10)
          : current.morningStart;
      const morningEnd =
        typeof body.morningEnd === 'string'
          ? body.morningEnd.slice(0, 10)
          : current.morningEnd;
      const eveningStart =
        typeof body.eveningStart === 'string'
          ? body.eveningStart.slice(0, 10)
          : current.eveningStart;
      const eveningEnd =
        typeof body.eveningEnd === 'string'
          ? body.eveningEnd.slice(0, 10)
          : current.eveningEnd;
      const morningShift =
        typeof body.morningShift === 'string'
          ? body.morningShift.slice(0, 40)
          : current.morningShift;
      const eveningShift =
        typeof body.eveningShift === 'string'
          ? body.eveningShift.slice(0, 40)
          : current.eveningShift;
      const trackingStartDate =
        typeof body.trackingStartDate === 'string' &&
        isValidDateISO(body.trackingStartDate)
          ? body.trackingStartDate
          : current.trackingStartDate;

      if (!fullName) {
        res.status(400).json({ error: 'Full name cannot be empty.' });
        return;
      }
      if (
        !Number.isFinite(salaryPerDay) ||
        salaryPerDay <= 0 ||
        salaryPerDay > 10_000_000
      ) {
        res
          .status(400)
          .json({ error: 'Salary per day must be a positive number.' });
        return;
      }

      const updated: StoredUserAccount = {
        ...current,
        fullName,
        salaryPerDay,
        currencySymbol,
        morningStart,
        morningEnd,
        eveningStart,
        eveningEnd,
        morningShift,
        eveningShift,
        trackingStartDate,
      };

      state.users[current.email] = updated;
      saveStore(state);
      broadcastAdminSync();

      res.json({ user: toPublicUser(updated) });
    }
  );

  app.post(
    '/api/me/password',
    requireUser,
    (req: Request & { authUser?: StoredUserAccount }, res: Response) => {
      const current = req.authUser!;
      const body = req.body as Record<string, unknown>;
      const existingPassword =
        typeof body.existingPassword === 'string' ? body.existingPassword : '';
      const newPassword =
        typeof body.newPassword === 'string' ? body.newPassword : '';

      if (!existingPassword) {
        res.status(400).json({ error: 'Please enter your existing password.' });
        return;
      }
      if (!verifyPassword(existingPassword, current.passwordHash)) {
        res.status(401).json({ error: 'Existing password is incorrect.' });
        return;
      }
      if (newPassword.length < 4 || newPassword.length > 128) {
        res
          .status(400)
          .json({ error: 'New password must be between 4 and 128 characters.' });
        return;
      }
      if (newPassword === existingPassword) {
        res
          .status(400)
          .json({ error: 'New password must be different from your existing password.' });
        return;
      }

      current.passwordHash = hashPassword(newPassword);
      const nextEpoch = (state.userEpochs[current.email] ?? 1) + 1;
      state.userEpochs[current.email] = nextEpoch;
      saveStore(state);

      const token = signToken({
        role: 'user',
        email: current.email,
        epoch: nextEpoch,
      });
      setUserSessionCookie(res, token);
      res.json({ token, updated: true });
    }
  );

  app.put(
    '/api/me/entries',
    requireUser,
    (req: Request & { authUser?: StoredUserAccount }, res: Response) => {
      const current = req.authUser!;
      const body = req.body as Record<string, unknown>;
      const date = typeof body.date === 'string' ? body.date : '';
      const status = body.status;
      const shift = body.shift;
      const note =
        typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';

      if (!isValidDateISO(date)) {
        res.status(400).json({ error: 'Invalid date format.' });
        return;
      }
      if (!isValidStatus(status)) {
        res.status(400).json({ error: 'Invalid attendance status.' });
        return;
      }

      let normalizedShift: ShiftOption | null = null;
      if (status !== 'Off') {
        normalizedShift = isValidShift(shift) ? shift : 'Both';
      }

      const newEntry: AttendanceEntry = {
        date,
        status,
        shift: normalizedShift,
        note,
        updatedAt: new Date().toISOString(),
      };

      const existing = state.entries[current.email] || [];
      const nextEntries = getSortedEntries([
        ...existing.filter((item) => item.date !== date),
        newEntry,
      ]);

      state.entries[current.email] = nextEntries;
      saveStore(state);
      broadcastUserEntries(current.email);
      broadcastAdminSync();

      res.json({ entries: nextEntries });
    }
  );

  app.post(
    '/api/me/entries/bulk',
    requireUser,
    (req: Request & { authUser?: StoredUserAccount }, res: Response) => {
      const current = req.authUser!;
      const body = req.body as Record<string, unknown>;
      const dates = Array.isArray(body.dates) ? body.dates : [];
      const status = body.status;

      if (!isValidStatus(status)) {
        res.status(400).json({ error: 'Invalid attendance status.' });
        return;
      }

      const validDates = dates
        .filter((d): d is string => typeof d === 'string' && isValidDateISO(d))
        .slice(0, 400);

      if (validDates.length === 0) {
        res.json({ entries: getSortedEntries(state.entries[current.email]) });
        return;
      }

      const nowISO = new Date().toISOString();
      const defaultShift: ShiftOption | null =
        status === 'Off' ? null : status === 'Half Day' ? 'Morning' : 'Both';
      const dateSet = new Set(validDates);

      const newEntries: AttendanceEntry[] = validDates.map((dateISO) => ({
        date: dateISO,
        status,
        shift: defaultShift,
        note: '',
        updatedAt: nowISO,
      }));

      const existing = state.entries[current.email] || [];
      const merged = getSortedEntries([
        ...existing.filter((entry) => !dateSet.has(entry.date)),
        ...newEntries,
      ]);

      state.entries[current.email] = merged;
      saveStore(state);
      broadcastUserEntries(current.email);
      broadcastAdminSync();

      res.json({ entries: merged });
    }
  );

  app.delete(
    '/api/me/entries/:date',
    requireUser,
    (req: Request & { authUser?: StoredUserAccount }, res: Response) => {
      const current = req.authUser!;
      const date = req.params.date;
      if (!isValidDateISO(date)) {
        res.status(400).json({ error: 'Invalid date.' });
        return;
      }

      const existing = state.entries[current.email] || [];
      const nextEntries = getSortedEntries(
        existing.filter((entry) => entry.date !== date)
      );
      state.entries[current.email] = nextEntries;
      saveStore(state);
      broadcastUserEntries(current.email);
      broadcastAdminSync();

      res.json({ entries: nextEntries });
    }
  );

  app.post(
    '/api/me/entries/reset',
    requireUser,
    (req: Request & { authUser?: StoredUserAccount }, res: Response) => {
      const current = req.authUser!;
      const body = req.body as Record<string, unknown>;
      const password = typeof body.password === 'string' ? body.password : '';

      if (!password) {
        res.status(400).json({ error: 'Please enter your password to continue.' });
        return;
      }
      if (!verifyPassword(password, current.passwordHash)) {
        res.status(401).json({ error: 'Incorrect password. Please try again.' });
        return;
      }

      state.entries[current.email] = [];
      saveStore(state);
      broadcastUserEntries(current.email);
      broadcastAdminSync();

      res.json({ entries: [] });
    }
  );

  // Seamless one-time migration of legacy localStorage users/entries
  app.post('/api/migrate-local', (req, res) => {
    const body = req.body as {
      users?: Array<Record<string, unknown>>;
      entriesByEmail?: Record<string, unknown>;
    };
    const rawUsers = Array.isArray(body?.users) ? body.users : [];
    const rawEntriesByEmail =
      body?.entriesByEmail && typeof body.entriesByEmail === 'object'
        ? body.entriesByEmail
        : {};

    let changed = false;

    for (const rawUser of rawUsers.slice(0, 100)) {
      if (!rawUser || typeof rawUser !== 'object') continue;
      const email =
        typeof rawUser.email === 'string' ? normalizeEmail(rawUser.email) : '';
      if (!isValidEmail(email) || state.users[email]) continue;

      const fullName =
        typeof rawUser.fullName === 'string' && rawUser.fullName.trim()
          ? rawUser.fullName.trim().slice(0, 100)
          : email;
      const plainPassword =
        typeof rawUser.password === 'string' && rawUser.password.length >= 4
          ? rawUser.password.slice(0, 128)
          : crypto.randomBytes(16).toString('hex');
      const salaryPerDay =
        Number.isFinite(Number(rawUser.salaryPerDay)) &&
        Number(rawUser.salaryPerDay) > 0
          ? Number(rawUser.salaryPerDay)
          : 500;

      const importedUser: StoredUserAccount = {
        email,
        fullName,
        passwordHash: hashPassword(plainPassword),
        salaryPerDay,
        morningStart:
          typeof rawUser.morningStart === 'string'
            ? rawUser.morningStart.slice(0, 10)
            : '09:00',
        morningEnd:
          typeof rawUser.morningEnd === 'string'
            ? rawUser.morningEnd.slice(0, 10)
            : '13:00',
        eveningStart:
          typeof rawUser.eveningStart === 'string'
            ? rawUser.eveningStart.slice(0, 10)
            : '15:00',
        eveningEnd:
          typeof rawUser.eveningEnd === 'string'
            ? rawUser.eveningEnd.slice(0, 10)
            : '19:00',
        morningShift:
          typeof rawUser.morningShift === 'string'
            ? rawUser.morningShift.slice(0, 40)
            : '09:00 AM - 01:00 PM',
        eveningShift:
          typeof rawUser.eveningShift === 'string'
            ? rawUser.eveningShift.slice(0, 40)
            : '03:00 PM - 07:00 PM',
        currencySymbol:
          typeof rawUser.currencySymbol === 'string' &&
          rawUser.currencySymbol.trim()
            ? rawUser.currencySymbol.trim().slice(0, 4)
            : '$',
        trackingStartDate:
          typeof rawUser.trackingStartDate === 'string' &&
          isValidDateISO(rawUser.trackingStartDate)
            ? rawUser.trackingStartDate
            : new Date().toISOString().slice(0, 10),
        createdAt:
          typeof rawUser.createdAt === 'string'
            ? rawUser.createdAt
            : new Date().toISOString(),
      };

      const candidateEntries = rawEntriesByEmail[email];
      const validEntries: AttendanceEntry[] = Array.isArray(candidateEntries)
        ? candidateEntries
            .filter(
              (item): item is AttendanceEntry =>
                Boolean(item) &&
                typeof item === 'object' &&
                typeof (item as AttendanceEntry).date === 'string' &&
                isValidDateISO((item as AttendanceEntry).date) &&
                isValidStatus((item as AttendanceEntry).status)
            )
            .map((item) => ({
              date: item.date,
              status: item.status,
              shift:
                item.status === 'Off'
                  ? null
                  : isValidShift(item.shift)
                  ? item.shift
                  : 'Both',
              note:
                typeof item.note === 'string'
                  ? item.note.trim().slice(0, 500)
                  : '',
              updatedAt:
                typeof item.updatedAt === 'string'
                  ? item.updatedAt
                  : new Date().toISOString(),
            }))
        : [];

      state.users[email] = importedUser;
      state.entries[email] = getSortedEntries(validEntries);
      state.userEpochs[email] = 1;
      changed = true;
    }

    if (changed) {
      saveStore(state);
      broadcastAdminSync();
    }

    res.json({ migrated: changed });
  });

  // --- Super Admin Routes ---
  app.post('/api/admin/unlock', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const password = typeof body.password === 'string' ? body.password : '';

    if (!verifyAdminPasscode(password, state)) {
      res
        .status(401)
        .json({ error: 'Incorrect admin password. Please try again.' });
      return;
    }

    const token = signToken({ role: 'admin', epoch: state.adminEpoch });
    res.json({
      token,
      users: getPublicUsersWithEntries(state),
    });
  });

  app.post('/api/admin/lock', requireAdmin, (_req, res) => {
    state.adminEpoch += 1;
    saveStore(state);
    broadcastAdminLocked();
    res.json({ locked: true });
  });

  app.post('/api/admin/password', requireAdmin, (req, res) => {
    if (process.env.ADMIN_PASSCODE?.trim()) {
      res.status(400).json({
        error:
          'Admin password is managed by the ADMIN_PASSCODE environment secret.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const currentPassword =
      typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword =
      typeof body.newPassword === 'string' ? body.newPassword : '';

    if (!verifyAdminPasscode(currentPassword, state)) {
      res
        .status(401)
        .json({ error: 'Existing admin password is incorrect.' });
      return;
    }

    if (newPassword.trim().length < 4 || newPassword.length > 128) {
      res
        .status(400)
        .json({ error: 'New password must be between 4 and 128 characters.' });
      return;
    }

    if (newPassword === currentPassword) {
      res
        .status(400)
        .json({ error: 'New password must be different from the current password.' });
      return;
    }

    state.adminPasswordHash = hashPassword(newPassword);
    saveStore(state);
    const token = signToken({ role: 'admin', epoch: state.adminEpoch });
    res.json({ token, updated: true });
  });

  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    res.json({
      users: getPublicUsersWithEntries(state),
    });
  });

  app.delete('/api/admin/users/:email', requireAdmin, (req, res) => {
    const email = normalizeEmail(decodeURIComponent(req.params.email || ''));
    if (!email || !state.users[email]) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    delete state.users[email];
    delete state.entries[email];
    delete state.userEpochs[email];
    saveStore(state);

    broadcastUserDeleted(email);
    broadcastAdminSync();

    res.json({ deleted: true, email });
  });

  // Frontend serving (Vite dev middleware in dev, static dist/ in production)
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        ...(process.env.DISABLE_HMR === 'true' ? { hmr: false } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ShiftLedger server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ShiftLedger server:', err);
  process.exit(1);
});
