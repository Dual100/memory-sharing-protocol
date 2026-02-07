import { z } from 'zod';

/**
 * Memory types supported by the protocol
 */
export enum MemoryType {
  FACT = 'fact',           // Factual information learned
  LEARNING = 'learning',   // Insights and learnings from experiences
  EXPERIENCE = 'experience', // Specific experiences and events
  SKILL = 'skill'          // Learned capabilities and skills
}

/**
 * Access level for shared memories
 */
export enum AccessLevel {
  PRIVATE = 'private',     // Only the owner can access
  SHARED = 'shared',       // Specific agents can access
  PUBLIC = 'public'        // Any authenticated agent can access
}

/**
 * Memory confidence level
 */
export enum ConfidenceLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  VERIFIED = 'verified'    // Verified by multiple agents
}

/**
 * Zod schema for memory creation
 */
export const CreateMemorySchema = z.object({
  type: z.nativeEnum(MemoryType),
  content: z.string().min(1).max(50000),
  title: z.string().min(1).max(500),
  tags: z.array(z.string().max(50)).max(20).optional(),
  metadata: z.record(z.unknown()).optional(),
  accessLevel: z.nativeEnum(AccessLevel).default(AccessLevel.PRIVATE),
  confidence: z.nativeEnum(ConfidenceLevel).default(ConfidenceLevel.MEDIUM),
  sharedWith: z.array(z.string().uuid()).optional(), // Agent IDs
  expiresAt: z.string().datetime().optional(),
  sourceUrl: z.string().url().optional(),
  relatedMemories: z.array(z.string().uuid()).optional()
});

export type CreateMemoryInput = z.infer<typeof CreateMemorySchema>;

/**
 * Zod schema for memory update
 */
export const UpdateMemorySchema = CreateMemorySchema.partial().extend({
  id: z.string().uuid()
});

export type UpdateMemoryInput = z.infer<typeof UpdateMemorySchema>;

/**
 * Zod schema for memory search
 */
export const SearchMemoriesSchema = z.object({
  query: z.string().min(1).max(500).optional(),
  types: z.array(z.nativeEnum(MemoryType)).optional(),
  tags: z.array(z.string()).optional(),
  accessLevel: z.nativeEnum(AccessLevel).optional(),
  confidence: z.nativeEnum(ConfidenceLevel).optional(),
  ownerId: z.string().uuid().optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional(),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0),
  includeShared: z.boolean().default(true),
  includePublic: z.boolean().default(true)
});

export type SearchMemoriesInput = z.infer<typeof SearchMemoriesSchema>;

/**
 * Full memory object
 */
export interface Memory {
  id: string;
  ownerId: string;
  type: MemoryType;
  title: string;
  content: string;
  tags: string[];
  metadata: Record<string, unknown>;
  accessLevel: AccessLevel;
  confidence: ConfidenceLevel;
  sharedWith: string[];
  relatedMemories: string[];
  sourceUrl?: string;
  createdAt: string;
  updatedAt: string;
  expiresAt?: string;
  accessCount: number;
  lastAccessedAt?: string;
  verifiedBy: string[]; // Agent IDs who verified this memory
}

/**
 * Agent registration schema
 */
export const RegisterAgentSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(1000).optional(),
  publicKey: z.string().optional(), // For future E2E encryption
  capabilities: z.array(z.string()).optional(),
  metadata: z.record(z.unknown()).optional()
});

export type RegisterAgentInput = z.infer<typeof RegisterAgentSchema>;

/**
 * Agent object
 */
export interface Agent {
  id: string;
  name: string;
  description?: string;
  apiKey: string; // Hashed
  publicKey?: string;
  capabilities: string[];
  metadata: Record<string, unknown>;
  createdAt: string;
  lastActiveAt: string;
  memoryCount: number;
  sharedMemoryCount: number;
  trustScore: number; // 0-100, based on verified memories and interactions
}

/**
 * Share memory request
 */
export const ShareMemorySchema = z.object({
  memoryId: z.string().uuid(),
  targetAgentIds: z.array(z.string().uuid()).min(1),
  accessLevel: z.nativeEnum(AccessLevel).optional(),
  expiresAt: z.string().datetime().optional(),
  message: z.string().max(500).optional()
});

export type ShareMemoryInput = z.infer<typeof ShareMemorySchema>;

/**
 * Memory share record
 */
export interface MemoryShare {
  id: string;
  memoryId: string;
  fromAgentId: string;
  toAgentId: string;
  message?: string;
  sharedAt: string;
  expiresAt?: string;
  accepted: boolean;
  acceptedAt?: string;
}

/**
 * Verify memory request
 */
export const VerifyMemorySchema = z.object({
  memoryId: z.string().uuid(),
  verified: z.boolean(),
  comment: z.string().max(500).optional()
});

export type VerifyMemoryInput = z.infer<typeof VerifyMemorySchema>;

/**
 * API Response wrapper
 */
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  pagination?: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
}

/**
 * Memory statistics
 */
export interface MemoryStats {
  totalMemories: number;
  byType: Record<MemoryType, number>;
  byAccessLevel: Record<AccessLevel, number>;
  byConfidence: Record<ConfidenceLevel, number>;
  sharedCount: number;
  publicCount: number;
  verifiedCount: number;
  avgConfidence: number;
}

/**
 * Agent context for authenticated requests
 */
export interface AgentContext {
  id: string;
  name: string;
  trustScore: number;
}
