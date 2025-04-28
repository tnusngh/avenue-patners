import type { Organizer } from "@/db/schema";

declare module "hono" {
  interface ContextVariableMap {
    userId: string;
    sessionId: string;
    organizerId: string;
    organizer: Organizer;
  }
}

export {};
