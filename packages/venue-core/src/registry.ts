import type { Venue, VenueAdapter } from "@app/domain";
import { VenueError } from "@app/domain";

/**
 * Registry of venue adapters. The rest of the system routes by {@link Venue}
 * and never hard-codes adapter behavior (README 4, 8.4).
 */
export class VenueAdapterRegistry {
  private readonly adapters = new Map<Venue, VenueAdapter>();

  register(adapter: VenueAdapter): this {
    this.adapters.set(adapter.venue, adapter);
    return this;
  }

  has(venue: Venue): boolean {
    return this.adapters.has(venue);
  }

  get(venue: Venue): VenueAdapter {
    const adapter = this.adapters.get(venue);
    if (!adapter) {
      throw new VenueError("UNSUPPORTED_OPERATION", `No adapter registered for venue ${venue}`, {
        venue,
      });
    }
    return adapter;
  }

  list(): VenueAdapter[] {
    return [...this.adapters.values()];
  }
}
