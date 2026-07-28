import type { LinkedVenueAccount, Venue } from "@app/domain";

export interface VenueAccountInput {
  venue: Venue;
  displayName: string;
  walletAddress?: string;
  externalAccountId?: string;
}

export interface VenueAccountView {
  id: string;
  venue: Venue;
  displayName: string;
  publicAccountIdentifier: string;
  walletAddress?: string;
  externalAccountId?: string;
  connectionStatus: "CONNECTED" | "DISCONNECTED" | "PENDING" | "ERROR";
  createdAt: string;
}

export interface VenueAccountStore {
  list(userId: string): Promise<VenueAccountView[]>;
  get(userId: string, id: string): Promise<VenueAccountView | null>;
  create(userId: string, input: VenueAccountInput): Promise<VenueAccountView>;
  delete(userId: string, id: string): Promise<boolean>;
}

/** Convert a stored account view into the domain adapter input. */
export function toLinkedAccount(userId: string, view: VenueAccountView): LinkedVenueAccount {
  return {
    id: view.id,
    userId,
    venue: view.venue,
    displayName: view.displayName,
    publicAccountIdentifier: view.publicAccountIdentifier,
    ...(view.walletAddress ? { walletAddress: view.walletAddress } : {}),
    ...(view.externalAccountId ? { externalAccountId: view.externalAccountId } : {}),
    connectionStatus: view.connectionStatus,
  };
}
