import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default';
import { GraphQLError } from 'graphql';
import { PrismaClient } from '@prisma/client';
import { addDays, startOfDay, formatISO } from 'date-fns';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

/* =========================
   Auth helpers (JWT + bcrypt)
   ========================= */
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
}
function getUserIdFromReq(req) {
  const auth = req.headers.authorization || '';
  const m = auth.match(/^Bearer (.+)$/i);
  if (!m) return null;
  try {
    const payload = jwt.verify(m[1], JWT_SECRET);
    return payload.sub;
  } catch {
    return null;
  }
}

/* =========================
   Alias validation (from Step 11)
   ========================= */
const ALIAS_RE = /^[a-z0-9-]{3,30}$/;
const RESERVED = new Set(['graphql', 'health', 'favicon.ico']);
const normalizeAlias = (s = '') => s.trim().toLowerCase();
const isAliasValid = (s) => ALIAS_RE.test(s) && !RESERVED.has(s);

/* =========================
   GraphQL schema & helpers
   ========================= */
const typeDefs = `#graphql
  type User {
    id: ID!
    email: String!
    createdAt: String!
  }

  type Link {
    id: ID!
    code: String!
    longUrl: String!
    createdAt: String!
    clickCount: Int!
    lastClickedAt: String
    ownerId: String
  }

  type DataPoint { date: String!, clicks: Int! }
  type Analytics { totalClicks: Int!, timeseries: [DataPoint!]! }

  type AuthPayload {
    token: String!
    user: User!
  }

  type Query {
    hello: String!
    me: User
    aliasAvailable(alias: String!): Boolean!
    links: [Link!]!
    analytics(code: String!, days: Int = 7): Analytics!
  }

  type Mutation {
    signup(email: String!, password: String!): AuthPayload!
    login(email: String!, password: String!): AuthPayload!
    createLink(longUrl: String!, customAlias: String): Link!
  }
`;

const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz';
const genCode = (len = 7) =>
  Array.from({ length: len }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');

const isValidHttpUrl = (u) => {
  try {
    const x = new URL(u);
    return x.protocol === 'http:' || x.protocol === 'https:';
  } catch {
    return false;
  }
};

const resolvers = {
  Query: {
    hello: () => 'Hello from GraphQL 👋',

    me: async (_p, _a, ctx) => {
      if (!ctx.userId) return null;
      return prisma.user.findUnique({ where: { id: ctx.userId } });
    },

    aliasAvailable: async (_p, { alias }) => {
      const a = normalizeAlias(alias);
      if (!isAliasValid(a)) return false;
      const found = await prisma.link.findUnique({ where: { code: a } });
      return !found;
    },

    links: () => prisma.link.findMany({ orderBy: { createdAt: 'desc' } }),

    analytics: async (_p, { code, days }) => {
      const link = await prisma.link.findUnique({ where: { code } });
      if (!link) throw new GraphQLError('Link not found', { extensions: { code: 'NOT_FOUND' } });

      const safeDays = Math.max(1, Math.min(Number(days) || 7, 90));
      const todayStart = startOfDay(new Date());
      const from = addDays(todayStart, -(safeDays - 1));

      const events = await prisma.clickEvent.findMany({
        where: { linkId: link.id, clickedAt: { gte: from } },
        orderBy: { clickedAt: 'asc' },
        select: { clickedAt: true },
      });

      const seriesMap = new Map();
      for (let i = 0; i < safeDays; i++) {
        const day = addDays(from, i);
        const key = formatISO(day, { representation: 'date' });
        seriesMap.set(key, 0);
      }

      for (const e of events) {
        const key = formatISO(startOfDay(e.clickedAt), { representation: 'date' });
        if (seriesMap.has(key)) seriesMap.set(key, seriesMap.get(key) + 1);
      }

      const timeseries = Array.from(seriesMap.entries()).map(([date, clicks]) => ({ date, clicks }));

      return {
        totalClicks: link.clickCount,
        timeseries,
      };
    },
  },

  Mutation: {
    // --- Auth ---
    signup: async (_p, { email, password }) => {
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
        throw new GraphQLError('Invalid email address', { extensions: { code: 'BAD_USER_INPUT' } });
      }
      if (!password || password.length < 6) {
        throw new GraphQLError('Password must be at least 6 characters', { extensions: { code: 'BAD_USER_INPUT' } });
      }
      const exists = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (exists) {
        throw new GraphQLError('Email already in use', { extensions: { code: 'BAD_USER_INPUT' } });
      }
      const passwordHash = await bcrypt.hash(password, 10);
      const user = await prisma.user.create({ data: { email: cleanEmail, passwordHash } });
      const token = signToken(user);
      return { token, user };
    },

    login: async (_p, { email, password }) => {
      const cleanEmail = String(email || '').trim().toLowerCase();
      const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (!user) {
        throw new GraphQLError('Invalid credentials', { extensions: { code: 'UNAUTHENTICATED' } });
      }
      const ok = await bcrypt.compare(password, user.passwordHash);
      if (!ok) {
        throw new GraphQLError('Invalid credentials', { extensions: { code: 'UNAUTHENTICATED' } });
      }
      const token = signToken(user);
      return { token, user };
    },

    // --- Links ---
    createLink: async (_p, { longUrl, customAlias }, ctx) => {
      if (!isValidHttpUrl(longUrl)) {
        throw new GraphQLError('Invalid URL. Use http(s)://...', { extensions: { code: 'BAD_USER_INPUT' } });
      }

      // custom alias flow
      if (customAlias && customAlias.trim()) {
        const code = normalizeAlias(customAlias);
        if (!isAliasValid(code)) {
          throw new GraphQLError(
            'Alias must be 3–30 chars, lowercase letters, numbers or hyphens, and not reserved.',
            { extensions: { code: 'BAD_USER_INPUT' } }
          );
        }
        const taken = await prisma.link.findUnique({ where: { code } });
        if (taken) {
          throw new GraphQLError('Alias already taken. Try another.', { extensions: { code: 'BAD_USER_INPUT' } });
        }
        const created = await prisma.link.create({
          data: { code, longUrl, ...(ctx.userId ? { ownerId: ctx.userId } : {}) },
        });
        return created;
      }

      // generate unique code
      for (let i = 0; i < 5; i++) {
        const code = genCode(7);
        try {
          return await prisma.link.create({
            data: { code, longUrl, ...(ctx.userId ? { ownerId: ctx.userId } : {}) },
          });
        } catch (e) {
          if (e?.code === 'P2002') continue;
          throw e;
        }
      }
      return prisma.link.create({
        data: { code: genCode(8), longUrl, ...(ctx.userId ? { ownerId: ctx.userId } : {}) },
      });
    },
  },
};

/* =========================
   Rate limiting (in-memory)
   ========================= */
const RATE_WINDOW_MS = 60_000; // 1 minute
const LIMITS = {
  signup: 5,
  login: 30,
  createLink: 10,
  aliasAvailable: 60,
  links: 120,
  analytics: 60,
  default: 60,
};
const buckets = new Map();

function rateLimitPlugin() {
  return {
    async requestDidStart() {
      return {
        async didResolveOperation(ctx) {
          const ip =
            ctx.contextValue?.ip ||
            ctx.request?.http?.headers?.get('x-forwarded-for') ||
            'anon';
          const opName = ctx.request.operationName || 'anonymous';
          const limit = LIMITS[opName] ?? LIMITS.default;

          const windowStart = Math.floor(Date.now() / RATE_WINDOW_MS) * RATE_WINDOW_MS;
          const key = `${ip}:${opName}:${windowStart}`;
          const used = (buckets.get(key) || 0) + 1;
          buckets.set(key, used);

          const prevKey = `${ip}:${opName}:${windowStart - RATE_WINDOW_MS}`;
          if (buckets.has(prevKey)) buckets.delete(prevKey);

          if (used > limit) {
            throw new GraphQLError('Too many requests. Please try again shortly.', {
              extensions: { code: 'TOO_MANY_REQUESTS' },
            });
          }
        },
      };
    },
  };
}

/* =========================
   Express + Apollo setup
   ========================= */
const PORT = process.env.PORT || 4000;
const app = express();

app.use(
  cors({
    origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json());

const server = new ApolloServer({
  typeDefs,
  resolvers,
  plugins: [ApolloServerPluginLandingPageLocalDefault(), rateLimitPlugin()],
});
await server.start();

app.use(
  '/graphql',
  expressMiddleware(server, {
    context: async ({ req }) => ({
      ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userId: getUserIdFromReq(req),
    }),
  })
);

// Health
app.get('/health', (_req, res) => res.send('OK'));

/* =========================
   Redirect route + logging
   ========================= */
app.get('/:code', async (req, res) => {
  try {
    const { code } = req.params;
    if (RESERVED.has(code)) return res.status(404).send('Short link not found');

    const link = await prisma.link.findUnique({ where: { code } });
    if (!link) return res.status(404).send('Short link not found');

    const ref = req.get('referer') || req.get('referrer') || null;
    const ua = req.get('user-agent') || null;
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString();

    try {
      const [updated] = await Promise.all([
        prisma.link.update({
          where: { id: link.id },
          data: { clickCount: { increment: 1 }, lastClickedAt: new Date() },
        }),
        prisma.clickEvent.create({
          data: { linkId: link.id, referrer: ref, ua, ip },
        }),
      ]);
      console.log('click logged: code=%s  newCount=%d', code, updated.clickCount);
    } catch (e) {
      console.error('DB update failed:', e);
    }

    return res.redirect(302, link.longUrl);
  } catch (err) {
    console.error('Redirect error:', err);
    return res.status(500).send('Internal error');
  }
});

/* =========================
   Start server
   ========================= */
app.listen(PORT, () => {
  console.log(`🚀 GraphQL ready at http://localhost:${PORT}/graphql`);
});
