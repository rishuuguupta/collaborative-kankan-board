import { Response } from "express";
import { BoardEvent } from "./types.js";

interface SSEClient {
  id: string;
  res: Response;
}

const clients = new Map<string, SSEClient>();

export function registerSSEClient(clientId: string, res: Response): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });

  clients.set(clientId, { id: clientId, res });

  const initialEvent: BoardEvent = {
    type: "connected",
    timestamp: new Date().toISOString(),
  };
  res.write(`data: ${JSON.stringify(initialEvent)}\n\n`);

  const heartbeat = setInterval(() => {
    if (!res.writableEnded) {
      res.write(": heartbeat\n\n");
    }
  }, 25000);

  res.on("close", () => {
    clearInterval(heartbeat);
    clients.delete(clientId);
  });
}

export function broadcastEvent(event: BoardEvent): void {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const [, client] of clients) {
    if (!client.res.writableEnded) {
      client.res.write(payload);
    }
  }
}

export function getConnectedClientsCount(): number {
  return clients.size;
}
