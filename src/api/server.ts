import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import Database from 'better-sqlite3';
import { MemoryStore } from '../storage/MemoryStore';
import { AgentStore } from '../storage/AgentStore';
import { createAgentRoutes } from './routes/agents';
import { createMemoryRoutes } from './routes/memories';
import { rateLimit } from '../auth';
import { ApiResponse } from '../types';

export interface ServerConfig {
  port?: number;
  db: Database.Database;
  corsOrigins?: string[];
  enableLogging?: boolean;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
}

export function createServer(config: ServerConfig): Express {
  const app = express();

  // Initialize stores
  const memoryStore = new MemoryStore(config.db);
  const agentStore = new AgentStore(config.db);

  // Security middleware
  app.use(helmet({
    contentSecurityPolicy: false // Disable for API
  }));

  // CORS
  app.use(cors({
    origin: config.corsOrigins || '*',
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
    credentials: true
  }));

  // Logging
  if (config.enableLogging !== false) {
    app.use(morgan('combined'));
  }

  // Body parsing
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Rate limiting
  app.use(rateLimit({
    max: config.rateLimitMax || 100,
    windowMs: config.rateLimitWindowMs || 60000
  }));

  // Health check
  app.get('/health', (_req: Request, res: Response) => {
    const response: ApiResponse<{ status: string; timestamp: string }> = {
      success: true,
      data: {
        status: 'healthy',
        timestamp: new Date().toISOString()
      }
    };
    res.json(response);
  });

  // API info
  app.get('/', (_req: Request, res: Response) => {
    const response: ApiResponse<object> = {
      success: true,
      data: {
        name: 'AI Agent Memory Sharing Protocol',
        version: '1.0.0',
        description: 'Protocol for AI agents to share memories, learnings, and experiences securely',
        endpoints: {
          agents: {
            'POST /agents/register': 'Register a new agent',
            'GET /agents/me': 'Get current agent info',
            'PATCH /agents/me': 'Update current agent',
            'DELETE /agents/me': 'Delete current agent',
            'POST /agents/token': 'Get JWT token',
            'POST /agents/me/regenerate-key': 'Regenerate API key',
            'GET /agents': 'List all agents',
            'GET /agents/:id': 'Get agent by ID'
          },
          memories: {
            'POST /memories': 'Create a new memory',
            'GET /memories/:id': 'Get memory by ID',
            'PATCH /memories/:id': 'Update memory',
            'DELETE /memories/:id': 'Delete memory',
            'POST /memories/search': 'Search memories',
            'POST /memories/:id/share': 'Share memory with agents',
            'GET /memories/shares/pending': 'Get pending shares',
            'POST /memories/shares/:shareId/accept': 'Accept share',
            'POST /memories/:id/verify': 'Verify memory',
            'GET /memories/stats': 'Get memory statistics'
          }
        },
        memoryTypes: ['fact', 'learning', 'experience', 'skill'],
        accessLevels: ['private', 'shared', 'public'],
        confidenceLevels: ['low', 'medium', 'high', 'verified'],
        authentication: {
          apiKey: 'X-API-Key header',
          jwt: 'Authorization: Bearer <token>'
        }
      }
    };
    res.json(response);
  });

  // Routes
  app.use('/agents', createAgentRoutes(agentStore));
  app.use('/memories', createMemoryRoutes(memoryStore, agentStore));

  // 404 handler
  app.use((_req: Request, res: Response) => {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Endpoint not found'
    };
    res.status(404).json(response);
  });

  // Error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server error:', err);

    const response: ApiResponse<null> = {
      success: false,
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? err.message : undefined
    };
    res.status(500).json(response);
  });

  return app;
}

export function startServer(app: Express, port: number = 3000): void {
  app.listen(port, () => {
    console.log(`Memory Sharing Protocol server running on port ${port}`);
    console.log(`API documentation: http://localhost:${port}/`);
    console.log(`Health check: http://localhost:${port}/health`);
  });
}

export default createServer;
