import { readFileSync } from 'node:fs';
import type { Order } from '@a2i/contracts';
import type { OrderRepository } from '../domain/OrderRepository.js';

/** In-memory adapter seeded from a JSON file. */
export class InMemoryOrderRepository implements OrderRepository {
  constructor(private readonly orders: Order[]) {}

  static fromFile(path: string): InMemoryOrderRepository {
    return new InMemoryOrderRepository(JSON.parse(readFileSync(path, 'utf8')) as Order[]);
  }

  async recentForCustomer(customerId: string, limit: number): Promise<Order[]> {
    return this.orders
      .filter((o) => o.customerId === customerId)
      .sort((a, b) => b.placedOn.localeCompare(a.placedOn))
      .slice(0, limit)
      .map((o) => structuredClone(o));
  }
}
