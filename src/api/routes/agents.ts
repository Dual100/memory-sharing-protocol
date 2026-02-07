import { Router, Request, Response } from 'express';
import { AgentStore } from '../../storage/AgentStore';
import { RegisterAgentSchema, ApiResponse, Agent } from '../../types';
import { generateToken, createCombinedAuth } from '../../auth';

export function createAgentRoutes(agentStore: AgentStore): Router {
  const router = Router();
  const auth = createCombinedAuth(agentStore);

  /**
   * POST /agents/register
   * Register a new agent and receive API key
   */
  router.post('/register', async (req: Request, res: Response): Promise<void> => {
    try {
      const parsed = RegisterAgentSchema.safeParse(req.body);

      if (!parsed.success) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Validation failed',
          message: parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ')
        };
        res.status(400).json(response);
        return;
      }

      const { agent, apiKey } = await agentStore.register(parsed.data);

      const response: ApiResponse<{ agent: Agent; apiKey: string; token: string }> = {
        success: true,
        data: {
          agent,
          apiKey,
          token: generateToken({
            id: agent.id,
            name: agent.name,
            trustScore: agent.trustScore
          })
        },
        message: 'Agent registered successfully. Save your API key securely - it cannot be retrieved later.'
      };

      res.status(201).json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to register agent',
        message: error instanceof Error ? error.message : 'Unknown error'
      };
      res.status(500).json(response);
    }
  });

  /**
   * GET /agents/me
   * Get current agent's info
   */
  router.get('/me', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const agent = agentStore.getById(req.agent!.id);

      if (!agent) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Agent not found'
        };
        res.status(404).json(response);
        return;
      }

      const response: ApiResponse<Agent> = {
        success: true,
        data: agent
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to get agent info'
      };
      res.status(500).json(response);
    }
  });

  /**
   * PATCH /agents/me
   * Update current agent's info
   */
  router.patch('/me', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const parsed = RegisterAgentSchema.partial().safeParse(req.body);

      if (!parsed.success) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Validation failed',
          message: parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ')
        };
        res.status(400).json(response);
        return;
      }

      const agent = agentStore.update(req.agent!.id, parsed.data);

      if (!agent) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Agent not found'
        };
        res.status(404).json(response);
        return;
      }

      const response: ApiResponse<Agent> = {
        success: true,
        data: agent,
        message: 'Agent updated successfully'
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to update agent'
      };
      res.status(500).json(response);
    }
  });

  /**
   * POST /agents/me/regenerate-key
   * Regenerate API key
   */
  router.post('/me/regenerate-key', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const newApiKey = await agentStore.regenerateApiKey(req.agent!.id);

      if (!newApiKey) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Agent not found'
        };
        res.status(404).json(response);
        return;
      }

      const response: ApiResponse<{ apiKey: string }> = {
        success: true,
        data: { apiKey: newApiKey },
        message: 'API key regenerated. Old key is now invalid.'
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to regenerate API key'
      };
      res.status(500).json(response);
    }
  });

  /**
   * POST /agents/token
   * Get a new JWT token using API key
   */
  router.post('/token', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const token = generateToken(req.agent!);

      const response: ApiResponse<{ token: string }> = {
        success: true,
        data: { token },
        message: 'Token generated successfully'
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to generate token'
      };
      res.status(500).json(response);
    }
  });

  /**
   * GET /agents
   * List agents (for discovery)
   */
  router.get('/', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const limit = Math.min(100, parseInt(req.query.limit as string) || 20);
      const offset = parseInt(req.query.offset as string) || 0;
      const search = req.query.search as string | undefined;

      const { agents, total } = agentStore.list({ limit, offset, search });

      // Remove sensitive info
      const publicAgents = agents.map(a => {
        const { apiKey, ...rest } = a;
        return rest;
      });

      const response: ApiResponse<Omit<Agent, 'apiKey'>[]> = {
        success: true,
        data: publicAgents,
        pagination: {
          total,
          limit,
          offset,
          hasMore: offset + agents.length < total
        }
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to list agents'
      };
      res.status(500).json(response);
    }
  });

  /**
   * GET /agents/:id
   * Get agent public info by ID
   */
  router.get('/:id', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const agent = agentStore.getPublicInfo(req.params.id);

      if (!agent) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Agent not found'
        };
        res.status(404).json(response);
        return;
      }

      const response: ApiResponse<Omit<Agent, 'apiKey'>> = {
        success: true,
        data: agent
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to get agent'
      };
      res.status(500).json(response);
    }
  });

  /**
   * DELETE /agents/me
   * Delete current agent and all their memories
   */
  router.delete('/me', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const deleted = agentStore.delete(req.agent!.id);

      if (!deleted) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Agent not found'
        };
        res.status(404).json(response);
        return;
      }

      const response: ApiResponse<null> = {
        success: true,
        message: 'Agent and all memories deleted successfully'
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to delete agent'
      };
      res.status(500).json(response);
    }
  });

  return router;
}

export default createAgentRoutes;
