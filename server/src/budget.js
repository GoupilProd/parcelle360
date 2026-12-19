import { DurableObject } from 'cloudflare:workers';
import { reserveSQL, jourUTC } from './budget-core.js';

// L'entité coordonnée est le budget d'inférence de cette seule bêta.
export class AssistantBudget extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS budget (day TEXT PRIMARY KEY, used INTEGER NOT NULL)');
    });
  }
  reserve() {
    const day = jourUTC();
    return reserveSQL(this.ctx.storage.sql, day);
  }
}
