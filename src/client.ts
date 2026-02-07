import {
  Memory,
  Agent,
  MemoryType,
  AccessLevel,
  ConfidenceLevel,
  CreateMemoryInput,
  UpdateMemoryInput,
  SearchMemoriesInput,
  ShareMemoryInput,
  MemoryStats,
  MemoryShare,
  ApiResponse,
  RegisterAgentInput
} from './types';

export interface ClientConfig {
  baseUrl: string;
  apiKey?: string;
  token?: string;
}

export class MemorySharingClient {
  private baseUrl: string;
  private apiKey?: string;
  private token?: string;

  constructor(config: ClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.apiKey = config.apiKey;
    this.token = config.token;
  }

  /**
   * Set API key for authentication
   */
  setApiKey(apiKey: string): void {
    this.apiKey = apiKey;
    this.token = undefined;
  }

  /**
   * Set JWT token for authentication
   */
  setToken(token: string): void {
    this.token = token;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown
  ): Promise<ApiResponse<T>> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    } else if (this.apiKey) {
      headers['X-API-Key'] = this.apiKey;
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined
    });

    return response.json();
  }

  // ========== Agent Methods ==========

  /**
   * Register a new agent
   */
  async register(input: RegisterAgentInput): Promise<ApiResponse<{ agent: Agent; apiKey: string; token: string }>> {
    const result = await this.request<{ agent: Agent; apiKey: string; token: string }>(
      'POST',
      '/agents/register',
      input
    );

    if (result.success && result.data) {
      this.apiKey = result.data.apiKey;
      this.token = result.data.token;
    }

    return result;
  }

  /**
   * Get current agent info
   */
  async getMe(): Promise<ApiResponse<Agent>> {
    return this.request<Agent>('GET', '/agents/me');
  }

  /**
   * Update current agent
   */
  async updateMe(input: Partial<RegisterAgentInput>): Promise<ApiResponse<Agent>> {
    return this.request<Agent>('PATCH', '/agents/me', input);
  }

  /**
   * Get a new JWT token
   */
  async getToken(): Promise<ApiResponse<{ token: string }>> {
    const result = await this.request<{ token: string }>('POST', '/agents/token');
    if (result.success && result.data) {
      this.token = result.data.token;
    }
    return result;
  }

  /**
   * Regenerate API key
   */
  async regenerateApiKey(): Promise<ApiResponse<{ apiKey: string }>> {
    const result = await this.request<{ apiKey: string }>('POST', '/agents/me/regenerate-key');
    if (result.success && result.data) {
      this.apiKey = result.data.apiKey;
    }
    return result;
  }

  /**
   * List agents
   */
  async listAgents(options?: { limit?: number; offset?: number; search?: string }): Promise<ApiResponse<Omit<Agent, 'apiKey'>[]>> {
    const params = new URLSearchParams();
    if (options?.limit) params.set('limit', String(options.limit));
    if (options?.offset) params.set('offset', String(options.offset));
    if (options?.search) params.set('search', options.search);

    const queryString = params.toString();
    return this.request<Omit<Agent, 'apiKey'>[]>('GET', `/agents${queryString ? `?${queryString}` : ''}`);
  }

  /**
   * Get agent by ID
   */
  async getAgent(id: string): Promise<ApiResponse<Omit<Agent, 'apiKey'>>> {
    return this.request<Omit<Agent, 'apiKey'>>('GET', `/agents/${id}`);
  }

  // ========== Memory Methods ==========

  /**
   * Create a new memory
   */
  async createMemory(input: CreateMemoryInput): Promise<ApiResponse<Memory>> {
    return this.request<Memory>('POST', '/memories', input);
  }

  /**
   * Get memory by ID
   */
  async getMemory(id: string): Promise<ApiResponse<Memory>> {
    return this.request<Memory>('GET', `/memories/${id}`);
  }

  /**
   * Update a memory
   */
  async updateMemory(id: string, input: Partial<UpdateMemoryInput>): Promise<ApiResponse<Memory>> {
    return this.request<Memory>('PATCH', `/memories/${id}`, input);
  }

  /**
   * Delete a memory
   */
  async deleteMemory(id: string): Promise<ApiResponse<null>> {
    return this.request<null>('DELETE', `/memories/${id}`);
  }

  /**
   * Search memories
   */
  async searchMemories(input: SearchMemoriesInput): Promise<ApiResponse<Memory[]>> {
    return this.request<Memory[]>('POST', '/memories/search', input);
  }

  /**
   * Share a memory
   */
  async shareMemory(memoryId: string, input: Omit<ShareMemoryInput, 'memoryId'>): Promise<ApiResponse<MemoryShare[]>> {
    return this.request<MemoryShare[]>('POST', `/memories/${memoryId}/share`, input);
  }

  /**
   * Get pending shares
   */
  async getPendingShares(): Promise<ApiResponse<MemoryShare[]>> {
    return this.request<MemoryShare[]>('GET', '/memories/shares/pending');
  }

  /**
   * Accept a share
   */
  async acceptShare(shareId: string): Promise<ApiResponse<null>> {
    return this.request<null>('POST', `/memories/shares/${shareId}/accept`);
  }

  /**
   * Verify a memory
   */
  async verifyMemory(memoryId: string, verified: boolean, comment?: string): Promise<ApiResponse<null>> {
    return this.request<null>('POST', `/memories/${memoryId}/verify`, { verified, comment });
  }

  /**
   * Get memory statistics
   */
  async getStats(): Promise<ApiResponse<MemoryStats>> {
    return this.request<MemoryStats>('GET', '/memories/stats');
  }

  // ========== Convenience Methods ==========

  /**
   * Create a fact memory
   */
  async storeFact(title: string, content: string, options?: Partial<CreateMemoryInput>): Promise<ApiResponse<Memory>> {
    return this.createMemory({
      type: MemoryType.FACT,
      title,
      content,
      accessLevel: AccessLevel.PRIVATE,
      confidence: ConfidenceLevel.MEDIUM,
      ...options
    });
  }

  /**
   * Create a learning memory
   */
  async storeLearning(title: string, content: string, options?: Partial<CreateMemoryInput>): Promise<ApiResponse<Memory>> {
    return this.createMemory({
      type: MemoryType.LEARNING,
      title,
      content,
      accessLevel: AccessLevel.PRIVATE,
      confidence: ConfidenceLevel.MEDIUM,
      ...options
    });
  }

  /**
   * Create an experience memory
   */
  async storeExperience(title: string, content: string, options?: Partial<CreateMemoryInput>): Promise<ApiResponse<Memory>> {
    return this.createMemory({
      type: MemoryType.EXPERIENCE,
      title,
      content,
      accessLevel: AccessLevel.PRIVATE,
      confidence: ConfidenceLevel.MEDIUM,
      ...options
    });
  }

  /**
   * Create a skill memory
   */
  async storeSkill(title: string, content: string, options?: Partial<CreateMemoryInput>): Promise<ApiResponse<Memory>> {
    return this.createMemory({
      type: MemoryType.SKILL,
      title,
      content,
      accessLevel: AccessLevel.PRIVATE,
      confidence: ConfidenceLevel.MEDIUM,
      ...options
    });
  }

  /**
   * Make a memory public
   */
  async makePublic(memoryId: string): Promise<ApiResponse<Memory>> {
    return this.updateMemory(memoryId, { accessLevel: AccessLevel.PUBLIC });
  }

  /**
   * Search for facts only
   */
  async searchFacts(query: string, limit: number = 20): Promise<ApiResponse<Memory[]>> {
    return this.searchMemories({
      query,
      types: [MemoryType.FACT],
      limit,
      offset: 0,
      includeShared: true,
      includePublic: true
    });
  }

  /**
   * Search for learnings only
   */
  async searchLearnings(query: string, limit: number = 20): Promise<ApiResponse<Memory[]>> {
    return this.searchMemories({
      query,
      types: [MemoryType.LEARNING],
      limit,
      offset: 0,
      includeShared: true,
      includePublic: true
    });
  }

  /**
   * Get all public memories
   */
  async getPublicMemories(limit: number = 20): Promise<ApiResponse<Memory[]>> {
    return this.searchMemories({
      accessLevel: AccessLevel.PUBLIC,
      includePublic: true,
      includeShared: true,
      limit,
      offset: 0
    });
  }

  /**
   * Get verified memories
   */
  async getVerifiedMemories(limit: number = 20): Promise<ApiResponse<Memory[]>> {
    return this.searchMemories({
      confidence: ConfidenceLevel.VERIFIED,
      includePublic: true,
      includeShared: true,
      limit,
      offset: 0
    });
  }
}

export default MemorySharingClient;
