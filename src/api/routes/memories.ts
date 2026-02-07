import { Router, Request, Response } from 'express';
import { MemoryStore } from '../../storage/MemoryStore';
import { AgentStore } from '../../storage/AgentStore';
import {
  CreateMemorySchema,
  UpdateMemorySchema,
  SearchMemoriesSchema,
  ShareMemorySchema,
  VerifyMemorySchema,
  ApiResponse,
  Memory,
  MemoryShare,
  MemoryStats
} from '../../types';
import { createCombinedAuth, requireTrustScore } from '../../auth';

export function createMemoryRoutes(memoryStore: MemoryStore, agentStore: AgentStore): Router {
  const router = Router();
  const auth = createCombinedAuth(agentStore);

  /**
   * POST /memories
   * Create a new memory
   */
  router.post('/', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const parsed = CreateMemorySchema.safeParse(req.body);

      if (!parsed.success) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Validation failed',
          message: parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ')
        };
        res.status(400).json(response);
        return;
      }

      const memory = memoryStore.create(req.agent!.id, parsed.data);

      const response: ApiResponse<Memory> = {
        success: true,
        data: memory,
        message: 'Memory created successfully'
      };

      res.status(201).json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to create memory',
        message: error instanceof Error ? error.message : 'Unknown error'
      };
      res.status(500).json(response);
    }
  });

  /**
   * GET /memories/:id
   * Get a specific memory by ID
   */
  router.get('/:id', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const memory = memoryStore.getById(req.params.id, req.agent!.id);

      if (!memory) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Memory not found or access denied'
        };
        res.status(404).json(response);
        return;
      }

      const response: ApiResponse<Memory> = {
        success: true,
        data: memory
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to get memory'
      };
      res.status(500).json(response);
    }
  });

  /**
   * PATCH /memories/:id
   * Update a memory
   */
  router.patch('/:id', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const parsed = UpdateMemorySchema.partial().safeParse({
        ...req.body,
        id: req.params.id
      });

      if (!parsed.success) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Validation failed',
          message: parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ')
        };
        res.status(400).json(response);
        return;
      }

      const memory = memoryStore.update(req.params.id, req.agent!.id, parsed.data);

      if (!memory) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Memory not found or access denied'
        };
        res.status(404).json(response);
        return;
      }

      const response: ApiResponse<Memory> = {
        success: true,
        data: memory,
        message: 'Memory updated successfully'
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to update memory'
      };
      res.status(500).json(response);
    }
  });

  /**
   * DELETE /memories/:id
   * Delete a memory
   */
  router.delete('/:id', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const deleted = memoryStore.delete(req.params.id, req.agent!.id);

      if (!deleted) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Memory not found or access denied'
        };
        res.status(404).json(response);
        return;
      }

      const response: ApiResponse<null> = {
        success: true,
        message: 'Memory deleted successfully'
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to delete memory'
      };
      res.status(500).json(response);
    }
  });

  /**
   * POST /memories/search
   * Search memories with filters
   */
  router.post('/search', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const parsed = SearchMemoriesSchema.safeParse(req.body);

      if (!parsed.success) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Validation failed',
          message: parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ')
        };
        res.status(400).json(response);
        return;
      }

      const { memories, total } = memoryStore.search(req.agent!.id, parsed.data);

      const response: ApiResponse<Memory[]> = {
        success: true,
        data: memories,
        pagination: {
          total,
          limit: parsed.data.limit ?? 20,
          offset: parsed.data.offset ?? 0,
          hasMore: (parsed.data.offset ?? 0) + memories.length < total
        }
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to search memories',
        message: error instanceof Error ? error.message : 'Unknown error'
      };
      res.status(500).json(response);
    }
  });

  /**
   * POST /memories/:id/share
   * Share a memory with other agents
   */
  router.post('/:id/share', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const parsed = ShareMemorySchema.safeParse({
        ...req.body,
        memoryId: req.params.id
      });

      if (!parsed.success) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Validation failed',
          message: parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ')
        };
        res.status(400).json(response);
        return;
      }

      const shares = memoryStore.shareMemory(req.agent!.id, parsed.data);

      const response: ApiResponse<MemoryShare[]> = {
        success: true,
        data: shares,
        message: `Memory shared with ${shares.length} agent(s)`
      };

      res.status(201).json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to share memory',
        message: error instanceof Error ? error.message : 'Unknown error'
      };
      res.status(500).json(response);
    }
  });

  /**
   * GET /memories/shares/pending
   * Get pending share requests for current agent
   */
  router.get('/shares/pending', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const shares = memoryStore.getPendingShares(req.agent!.id);

      const response: ApiResponse<MemoryShare[]> = {
        success: true,
        data: shares
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to get pending shares'
      };
      res.status(500).json(response);
    }
  });

  /**
   * POST /memories/shares/:shareId/accept
   * Accept a shared memory
   */
  router.post('/shares/:shareId/accept', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const accepted = memoryStore.acceptShare(req.params.shareId, req.agent!.id);

      if (!accepted) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Share not found or not addressed to you'
        };
        res.status(404).json(response);
        return;
      }

      const response: ApiResponse<null> = {
        success: true,
        message: 'Share accepted successfully'
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to accept share'
      };
      res.status(500).json(response);
    }
  });

  /**
   * POST /memories/:id/verify
   * Verify a memory (requires trust score >= 60)
   */
  router.post(
    '/:id/verify',
    auth,
    requireTrustScore(60),
    async (req: Request, res: Response): Promise<void> => {
      try {
        const parsed = VerifyMemorySchema.safeParse({
          ...req.body,
          memoryId: req.params.id
        });

        if (!parsed.success) {
          const response: ApiResponse<null> = {
            success: false,
            error: 'Validation failed',
            message: parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ')
          };
          res.status(400).json(response);
          return;
        }

        const verified = memoryStore.verifyMemory(
          req.params.id,
          req.agent!.id,
          parsed.data.verified,
          parsed.data.comment
        );

        if (!verified) {
          const response: ApiResponse<null> = {
            success: false,
            error: 'Memory not found, access denied, or cannot verify own memories'
          };
          res.status(400).json(response);
          return;
        }

        const response: ApiResponse<null> = {
          success: true,
          message: parsed.data.verified
            ? 'Memory verified successfully'
            : 'Memory marked as unverified'
        };

        res.json(response);
      } catch (error) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Failed to verify memory'
        };
        res.status(500).json(response);
      }
    }
  );

  /**
   * GET /memories/stats
   * Get memory statistics for current agent
   */
  router.get('/stats', auth, async (req: Request, res: Response): Promise<void> => {
    try {
      const stats = memoryStore.getStats(req.agent!.id);

      const response: ApiResponse<MemoryStats> = {
        success: true,
        data: stats
      };

      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Failed to get stats'
      };
      res.status(500).json(response);
    }
  });

  return router;
}

export default createMemoryRoutes;
