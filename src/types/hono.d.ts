declare module "hono" {
  interface ContextVariableMap {
    userId: string;
    sessionId: string;
    organizerId: string;
  }
}

export {};
