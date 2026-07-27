import type { DecimalString } from "./money";
import type { InstrumentType, Venue } from "./instruments";
import type { LiveDataMeta } from "./market";
import type { OrderSide, OrderStatus, OrderType } from "./order";

/** Live portfolio snapshot returned by a venue adapter (never persisted live). */
export interface LivePosition {
  venue: Venue;
  externalMarketId: string;
  externalOutcomeId?: string;
  instrumentType: InstrumentType;
  marketTitle: string;
  side: OrderSide;
  quantity: DecimalString;
  averageEntryPrice: DecimalString;
  currentPrice?: DecimalString;
  unrealizedPnl?: DecimalString;
  // Perpetual-only
  leverage?: DecimalString;
  liquidationPrice?: DecimalString;
  marginUsed?: DecimalString;
}

export interface LiveOpenOrder {
  venue: Venue;
  externalOrderId: string;
  externalMarketId: string;
  externalOutcomeId?: string;
  side: OrderSide;
  orderType: OrderType;
  price?: DecimalString;
  size: DecimalString;
  filledSize: DecimalString;
  status: OrderStatus;
  createdAt: string;
}

export interface LiveBalance {
  asset: string;
  available: DecimalString;
  total: DecimalString;
}

export interface LivePortfolio {
  venue: Venue;
  accountRef: string;
  equity?: DecimalString;
  balances: LiveBalance[];
  positions: LivePosition[];
  openOrders: LiveOpenOrder[];
  meta: LiveDataMeta;
}
