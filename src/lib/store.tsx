import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { notify } from '@/components/ui';
import { supabase } from './supabase';
import type { AppData, Expense, Group, GroupType, Payment, Split } from './types';

const EMPTY: AppData = { version: 1, groups: [], expenses: [], payments: [], maintenancePaid: {} };
const TABLES = ['groups', 'group_members', 'expenses', 'payments', 'maintenance_payments'] as const;

/** Random UUID v4 (ids are created on the device so changes can show instantly). */
export function uid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function maintenanceKey(groupId: string, month: string, memberId: string) {
  return `${groupId}|${month}|${memberId}`;
}

export interface InvitePreview {
  id: string;
  name: string;
  type: GroupType;
  already_member: boolean;
  members: { id: string; name: string }[];
}

interface Store {
  data: AppData;
  refresh(): Promise<void>;
  saveGroup(group: Group): void;
  deleteGroup(groupId: string): void;
  saveExpense(expense: Expense): void;
  deleteExpense(expenseId: string): void;
  addPayment(payment: Payment): void;
  deletePayment(paymentId: string): void;
  setMaintenancePaid(groupId: string, month: string, memberId: string, paidOn: string | null): void;
  previewInvite(code: string): Promise<{ preview: InvitePreview | null; error: string | null }>;
  joinGroup(code: string, memberId: string | null, displayName: string): Promise<{ groupId: string | null; error: string | null }>;
  leaveGroup(groupId: string): Promise<string | null>;
}

const StoreContext = createContext<Store | null>(null);

// ------------------------------------------------------------------ server <-> app mapping

async function must<T extends { error: { message: string } | null }>(q: PromiseLike<T>): Promise<T> {
  const res = await q;
  if (res.error) throw new Error(res.error.message);
  return res;
}

/** Fetch every row the user can see (RLS limits it to their groups), 1000 at a time. */
async function fetchRows(table: (typeof TABLES)[number]): Promise<any[]> {
  const rows: any[] = [];
  for (let from = 0; ; from += 1000) {
    // Stable ordering so pages never skip or repeat rows.
    const base = supabase.from(table).select('*');
    const ordered =
      table === 'maintenance_payments'
        ? base.order('group_id').order('month').order('member_id')
        : base.order('created_at').order('id');
    const { data } = await must(ordered.range(from, from + 999));
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}

async function fetchAll(): Promise<AppData> {
  const [groups, members, expenses, payments, maint] = await Promise.all(TABLES.map(fetchRows));
  return {
    version: 1,
    groups: groups
      .map(
        (g): Group => ({
          id: g.id,
          name: g.name,
          type: g.type,
          currency: g.currency,
          createdAt: g.created_at,
          inviteCode: g.invite_code,
          createdBy: g.created_by,
          maintenanceAmount: g.maintenance_amount ?? undefined,
          members: members
            .filter((m) => m.group_id === g.id)
            .map((m) => ({ id: m.id, name: m.name, phone: m.phone ?? null, userId: m.user_id })),
        }),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    expenses: expenses.map(
      (e): Expense => ({
        id: e.id,
        groupId: e.group_id,
        title: e.title,
        amount: Number(e.amount),
        paidBy: e.paid_by,
        split: e.split as Split,
        category: e.category,
        date: e.date,
        note: e.note ?? undefined,
        createdAt: e.created_at,
      }),
    ),
    payments: payments.map(
      (p): Payment => ({
        id: p.id,
        groupId: p.group_id,
        from: p.from_member,
        to: p.to_member,
        amount: Number(p.amount),
        date: p.date,
        createdAt: p.created_at,
      }),
    ),
    maintenancePaid: Object.fromEntries(
      maint.map((m) => [maintenanceKey(m.group_id, m.month, m.member_id), m.paid_on as string]),
    ),
  };
}

const expenseRow = (e: Expense) => ({
  id: e.id,
  group_id: e.groupId,
  title: e.title,
  amount: e.amount,
  paid_by: e.paidBy,
  split: e.split,
  category: e.category,
  date: e.date,
  note: e.note ?? null,
});

// ------------------------------------------------------------------ provider

/**
 * Data lives in Supabase and is cached on the device for a fast start.
 * Every change is applied on screen immediately, then saved to the server;
 * if the server refuses, the user is told and the data is reloaded.
 * Changes made by other members arrive through Supabase Realtime.
 */
export function StoreProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const [data, setData] = useState<AppData>(EMPTY);
  const [loading, setLoading] = useState(!!userId);
  const dataRef = useRef(data);
  dataRef.current = data;
  const cacheKey = `qbook:cache:${userId}`;

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const fresh = await fetchAll();
      setData(fresh);
      AsyncStorage.setItem(cacheKey, JSON.stringify(fresh)).catch(() => {});
    } catch (e) {
      console.warn('QBook sync failed', e);
    } finally {
      setLoading(false);
    }
  }, [userId, cacheKey]);

  useEffect(() => {
    if (!userId) {
      setData(EMPTY);
      setLoading(false);
      return;
    }
    setLoading(true);
    AsyncStorage.getItem(cacheKey)
      .then((raw) => {
        if (raw) {
          setData({ ...EMPTY, ...(JSON.parse(raw) as AppData) });
          setLoading(false);
        }
      })
      .catch(() => {})
      .finally(refresh);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 400);
    };
    const channel = supabase.channel(`qbook-${userId}`);
    for (const table of TABLES) channel.on('postgres_changes', { event: '*', schema: 'public', table }, schedule);
    channel.subscribe();
    const appState = AppState.addEventListener('change', (s) => s === 'active' && schedule());

    return () => {
      clearTimeout(timer);
      appState.remove();
      supabase.removeChannel(channel);
    };
  }, [userId, cacheKey, refresh]);

  const store = useMemo<Store>(() => {
    /** Apply a change locally right away, then save it to the server. */
    const mutate = (local: (d: AppData) => AppData, remote: () => Promise<unknown>, refreshAfter = false) => {
      setData(local);
      remote()
        .then(() => (refreshAfter ? refresh() : undefined))
        .catch((e: Error) => {
          notify('Could not save', e.message);
          refresh();
        });
    };

    return {
      data,
      refresh,

      saveGroup: (group) => {
        const prev = dataRef.current.groups.find((g) => g.id === group.id);
        const fields = {
          name: group.name,
          type: group.type,
          currency: group.currency,
          maintenance_amount: group.maintenanceAmount ?? null,
        };
        mutate(
          (d) => ({
            ...d,
            groups: prev
              ? d.groups.map((g) => (g.id === group.id ? { ...prev, ...group } : g))
              : [{ ...group, createdBy: userId ?? undefined }, ...d.groups],
          }),
          async () => {
            if (!prev) {
              await must(supabase.from('groups').insert({ id: group.id, ...fields }));
            } else {
              await must(supabase.from('groups').update(fields).eq('id', group.id));
            }
            const before = new Map((prev?.members ?? []).map((m) => [m.id, m]));
            const after = new Set(group.members.map((m) => m.id));
            const removed = [...before.keys()].filter((id) => !after.has(id));
            if (removed.length) await must(supabase.from('group_members').delete().in('id', removed));
            const added = group.members.filter((m) => !before.has(m.id));
            if (added.length) {
              await must(
                supabase.from('group_members').insert(
                  added.map((m) => ({ id: m.id, group_id: group.id, name: m.name, phone: m.phone || null, user_id: m.userId ?? null })),
                ),
              );
            }
            for (const m of group.members) {
              const old = before.get(m.id);
              if (old && (old.name !== m.name || (old.phone || null) !== (m.phone || null))) {
                await must(supabase.from('group_members').update({ name: m.name, phone: m.phone || null }).eq('id', m.id));
              }
            }
          },
          !prev, // reload new groups to pick up the server-made invite code
        );
      },

      deleteGroup: (groupId) =>
        mutate(
          (d) => ({
            ...d,
            groups: d.groups.filter((g) => g.id !== groupId),
            expenses: d.expenses.filter((e) => e.groupId !== groupId),
            payments: d.payments.filter((p) => p.groupId !== groupId),
            maintenancePaid: Object.fromEntries(
              Object.entries(d.maintenancePaid).filter(([k]) => !k.startsWith(`${groupId}|`)),
            ),
          }),
          () => must(supabase.from('groups').delete().eq('id', groupId)),
        ),

      saveExpense: (expense) =>
        mutate(
          (d) => ({
            ...d,
            expenses: d.expenses.some((e) => e.id === expense.id)
              ? d.expenses.map((e) => (e.id === expense.id ? expense : e))
              : [expense, ...d.expenses],
          }),
          () => must(supabase.from('expenses').upsert(expenseRow(expense))),
        ),

      deleteExpense: (expenseId) =>
        mutate(
          (d) => ({ ...d, expenses: d.expenses.filter((e) => e.id !== expenseId) }),
          () => must(supabase.from('expenses').delete().eq('id', expenseId)),
        ),

      addPayment: (p) =>
        mutate(
          (d) => ({ ...d, payments: [p, ...d.payments] }),
          () =>
            must(
              supabase.from('payments').insert({
                id: p.id,
                group_id: p.groupId,
                from_member: p.from,
                to_member: p.to,
                amount: p.amount,
                date: p.date,
              }),
            ),
        ),

      deletePayment: (paymentId) =>
        mutate(
          (d) => ({ ...d, payments: d.payments.filter((p) => p.id !== paymentId) }),
          () => must(supabase.from('payments').delete().eq('id', paymentId)),
        ),

      setMaintenancePaid: (groupId, month, memberId, paidOn) =>
        mutate(
          (d) => {
            const next = { ...d.maintenancePaid };
            const key = maintenanceKey(groupId, month, memberId);
            if (paidOn) next[key] = paidOn;
            else delete next[key];
            return { ...d, maintenancePaid: next };
          },
          () =>
            paidOn
              ? must(supabase.from('maintenance_payments').upsert({ group_id: groupId, month, member_id: memberId, paid_on: paidOn }))
              : must(
                  supabase
                    .from('maintenance_payments')
                    .delete()
                    .match({ group_id: groupId, month, member_id: memberId }),
                ),
        ),

      previewInvite: async (code) => {
        const { data: preview, error } = await supabase.rpc('group_invite_preview', { code });
        return { preview: (preview as InvitePreview | null) ?? null, error: error?.message ?? null };
      },

      joinGroup: async (code, memberId, displayName) => {
        const { data: groupId, error } = await supabase.rpc('join_group', {
          code,
          member_id: memberId,
          display_name: displayName,
        });
        if (error) return { groupId: null, error: error.message };
        await refresh();
        return { groupId: groupId as string, error: null };
      },

      leaveGroup: async (groupId) => {
        const { error } = await supabase.rpc('leave_group', { gid: groupId });
        if (error) return error.message;
        await refresh();
        return null;
      },
    };
  }, [data, refresh, userId]);

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const s = useContext(StoreContext);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}

/** Everything needed for one group's screens. */
export function useGroupData(groupId: string | undefined) {
  const { data } = useStore();
  return useMemo(() => {
    const group = data.groups.find((g) => g.id === groupId);
    const expenses = data.expenses.filter((e) => e.groupId === groupId);
    const payments = data.payments.filter((p) => p.groupId === groupId);
    return { group, expenses, payments };
  }, [data, groupId]);
}
