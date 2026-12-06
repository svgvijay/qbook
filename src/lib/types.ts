export type GroupType = 'trip' | 'bills' | 'apartment' | 'other';

export interface Member {
  id: string;
  name: string;
  /** Optional, digits with an optional leading + (e.g. +919876543210). Used for WhatsApp invites. */
  phone?: string | null;
  /** Set once this person has joined the group with their own account. */
  userId?: string | null;
}

export interface Group {
  id: string;
  name: string;
  type: GroupType;
  currency: string;
  members: Member[];
  createdAt: string;
  /** Code others use to join (assigned by the server). */
  inviteCode?: string;
  createdBy?: string;
  /** Apartment groups: maintenance due per member (flat) per month, in minor units (paise/cents). */
  maintenanceAmount?: number;
}

export type SplitMode = 'equal' | 'exact' | 'percent' | 'shares';

/**
 * values meaning per mode:
 *  equal   -> 1 if the member is included, 0 otherwise
 *  exact   -> amount in minor units
 *  percent -> percentage (0-100)
 *  shares  -> weight (e.g. 2 for a couple)
 */
export interface Split {
  mode: SplitMode;
  values: Record<string, number>;
}

export interface Expense {
  id: string;
  groupId: string;
  title: string;
  /** minor units (paise / cents) */
  amount: number;
  paidBy: string;
  split: Split;
  category: string;
  /** YYYY-MM-DD */
  date: string;
  note?: string;
  createdAt: string;
}

/** A settle-up payment: `from` paid `to` money directly. */
export interface Payment {
  id: string;
  groupId: string;
  from: string;
  to: string;
  amount: number;
  date: string;
  createdAt: string;
}

export interface AppData {
  version: 1;
  groups: Group[];
  expenses: Expense[];
  payments: Payment[];
  /** key `${groupId}|${YYYY-MM}|${memberId}` -> date paid (YYYY-MM-DD) */
  maintenancePaid: Record<string, string>;
}

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}
