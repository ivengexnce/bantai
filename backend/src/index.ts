import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config/env';
import { isAllowedOrigin } from './config/origins';
import { authRateLimiter, generalRateLimiter } from './middleware/rate-limit.middleware';
import { rejectUnsafePayloadKeys } from './middleware/sanitize.middleware';
import authRoutes from './routes/auth.routes';
import chatRoutes from './routes/chat.routes';
import assistantRoutes from './routes/assistant.routes';
import learningRoutes from './routes/learning.routes';
import { inferenceService } from './services/ai/inference.service';
import { sanitizeForLog } from './utils/security';

export const app = express();

class CorsOriginError extends Error {
  status = 403;
  constructor(message: string) {
    super(message);
    this.name = 'CorsOriginError';
  }
}

app.disable('x-powered-by');
if (config.trustProxy !== 'false') {
  app.set(
    'trust proxy',
    config.trustProxy === 'true' ? true : /^\d+$/.test(config.trustProxy) ? Number(config.trustProxy) : 1
  );
}

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"],
      objectSrc: ["'none'"],
      formAction: ["'none'"]
    }
  },
  frameguard: { action: 'deny' },
  noSniff: true,
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  referrerPolicy: { policy: 'no-referrer' },
  hsts: config.nodeEnv === 'production' ? { maxAge: 31536000, includeSubDomains: true } : false
}));

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) {
      if (config.nodeEnv !== 'production') return callback(null, true);
      return callback(new CorsOriginError('CORS: Origin header required in production'), false);
    }
    if (isAllowedOrigin(origin)) {
      callback(null, true);
    } else {
      callback(new CorsOriginError(`CORS: origin '${sanitizeForLog(origin)}' is not allowed`), false);
    }
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-csrf-token'],
  credentials: true
}));

app.use('/api', generalRateLimiter);

export { authRateLimiter };

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(rejectUnsafePayloadKeys);

app.get('/', (_req, res) => {
  res.json({
    status: 'online',
    message: 'BANTAI Backend API is running securely.',
    health: '/api/health'
  });
});

app.get('/api/health', async (_req, res) => {
  const backendStatus = await inferenceService.checkLocalBackendStatus();
  res.json({
    status: 'online',
    product: 'BANTAI',
    tagline: 'Apna Model. Apna Dimaag. Apna AI.',
    timestamp: new Date().toISOString(),
    aiEngine: backendStatus
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/learning', learningRoutes);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route not found'
  });
});

app.use((err: Error & { status?: number; type?: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof CorsOriginError || err.status === 403) {
    return res.status(403).json({ success: false, error: 'Forbidden: Cross-origin request denied.' });
  }
  if (err.type === 'entity.parse.failed' || err.status === 400) {
    return res.status(400).json({ success: false, error: 'Malformed JSON request payload.' });
  }
  if (err.type === 'entity.too.large' || err.status === 413) {
    return res.status(413).json({ success: false, error: 'Request payload exceeds maximum allowed size.' });
  }
  console.error('[BANTAI-SERVER-ERROR]', sanitizeForLog(err));
  res.status(500).json({
    success: false,
    error: config.nodeEnv === 'production' ? 'Internal Server Error' : sanitizeForLog(err) || 'Internal Server Error'
  });
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(config.port, config.host, () => {
    console.log(`====================================================`);
    console.log(`  BANTAI API Server listening on ${config.host}:${config.port}`);
    console.log(`  Tagline: Apna Model. Apna Dimaag. Apna AI.`);
    console.log(`  Inference Provider: ${config.inferenceProvider}`);
    console.log(`  Strict Data Separation: Active (Mongo=Users, Firebase=Chat)`);
    console.log(`====================================================`);
  });
}
