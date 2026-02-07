import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AgentStore } from '../storage/AgentStore';
import { AgentContext, ApiResponse } from '../types';

const JWT_SECRET = process.env.JWT_SECRET || 'memory-sharing-protocol-secret-change-in-production';
const JWT_EXPIRY = process.env.JWT_EXPIRY || '24h';

declare global {
  namespace Express {
    interface Request {
      agent?: AgentContext;
    }
  }
}

/**
 * Generate JWT token for an authenticated agent
 */
export function generateToken(agent: AgentContext): string {
  return jwt.sign(
    {
      id: agent.id,
      name: agent.name,
      trustScore: agent.trustScore
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRY }
  );
}

/**
 * Verify JWT token
 */
export function verifyToken(token: string): AgentContext | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AgentContext;
    return decoded;
  } catch {
    return null;
  }
}

/**
 * Authentication middleware using API key
 */
export function createApiKeyAuth(agentStore: AgentStore) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const apiKey = req.headers['x-api-key'] as string;

    if (!apiKey) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'API key required. Provide X-API-Key header.'
      };
      res.status(401).json(response);
      return;
    }

    try {
      const agent = await agentStore.getByApiKey(apiKey);

      if (!agent) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Invalid API key'
        };
        res.status(401).json(response);
        return;
      }

      req.agent = {
        id: agent.id,
        name: agent.name,
        trustScore: agent.trustScore
      };

      next();
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Authentication failed'
      };
      res.status(500).json(response);
    }
  };
}

/**
 * Authentication middleware using JWT token
 */
export function jwtAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Bearer token required. Provide Authorization: Bearer <token> header.'
    };
    res.status(401).json(response);
    return;
  }

  const token = authHeader.substring(7);
  const agent = verifyToken(token);

  if (!agent) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Invalid or expired token'
    };
    res.status(401).json(response);
    return;
  }

  req.agent = agent;
  next();
}

/**
 * Combined authentication middleware (accepts both API key and JWT)
 */
export function createCombinedAuth(agentStore: AgentStore) {
  const apiKeyAuth = createApiKeyAuth(agentStore);

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;

    // Try JWT first
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const agent = verifyToken(token);

      if (agent) {
        req.agent = agent;
        next();
        return;
      }
    }

    // Fall back to API key
    await apiKeyAuth(req, res, next);
  };
}

/**
 * Optional authentication middleware - doesn't fail if not authenticated
 */
export function createOptionalAuth(agentStore: AgentStore) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const apiKey = req.headers['x-api-key'] as string;
    const authHeader = req.headers.authorization;

    // Try JWT
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const agent = verifyToken(token);
      if (agent) {
        req.agent = agent;
        next();
        return;
      }
    }

    // Try API key
    if (apiKey) {
      try {
        const agent = await agentStore.getByApiKey(apiKey);
        if (agent) {
          req.agent = {
            id: agent.id,
            name: agent.name,
            trustScore: agent.trustScore
          };
        }
      } catch {
        // Ignore errors for optional auth
      }
    }

    next();
  };
}

/**
 * Rate limiting helper (simple in-memory implementation)
 */
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(options: { windowMs?: number; max?: number } = {}) {
  const { windowMs = 60000, max = 100 } = options;

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.agent?.id || req.ip || 'anonymous';
    const now = Date.now();

    let record = rateLimitMap.get(key);

    if (!record || now > record.resetAt) {
      record = { count: 0, resetAt: now + windowMs };
      rateLimitMap.set(key, record);
    }

    record.count++;

    if (record.count > max) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Rate limit exceeded. Try again later.'
      };
      res.status(429).json(response);
      return;
    }

    // Set rate limit headers
    res.setHeader('X-RateLimit-Limit', max);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, max - record.count));
    res.setHeader('X-RateLimit-Reset', Math.ceil(record.resetAt / 1000));

    next();
  };
}

/**
 * Trust score check middleware
 */
export function requireTrustScore(minScore: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.agent) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Authentication required'
      };
      res.status(401).json(response);
      return;
    }

    if (req.agent.trustScore < minScore) {
      const response: ApiResponse<null> = {
        success: false,
        error: `Minimum trust score of ${minScore} required. Your score: ${req.agent.trustScore}`
      };
      res.status(403).json(response);
      return;
    }

    next();
  };
}
