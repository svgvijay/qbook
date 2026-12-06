import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { Button, Card, confirm, Empty, notify, Row, Screen, Segmented, T } from '@/components/ui';
import { categoryMeta, formatDate, formatMonth, groupTypeMeta, shiftMonth, todayISO } from '@/lib/meta';
import { formatMoney } from '@/lib/money';
import { inviteMessage, openWhatsApp, whatsappNumber } from '@/lib/invite';
import { computeBalances, simplifyDebts } from '@/lib/split';
import { maintenanceKey, useGroupData, useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { Expense, Group, Payment } from '@/lib/types';

type Tab = 'expenses' | 'balances' | 'maintenance';

export default function GroupDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const t = useTheme();
  const { group, expenses, payments } = useGroupData(id);
  const [tab, setTab] = useState<Tab>(group?.type === 'apartment' ? 'maintenance' : 'expenses');

  const balances = useMemo(
    () => (group ? computeBalances(group.members.map((m) => m.id), expenses, payments) : {}),
    [group, expenses, payments],
  );
  const transfers = useMemo(() => simplifyDebts(balances), [balances]);

  if (!group) {
    return (
      <Screen>
        <Empty emoji="🔍" title="Group not found" />
      </Screen>
    );
  }

  const total = expenses.reduce((a, e) => a + e.amount, 0);
  const meta = groupTypeMeta(group.type);
  const tabs: { key: Tab; label: string }[] = [
    { key: 'expenses', label: 'Expenses' },
    { key: 'balances', label: 'Balances' },
  ];
  if (group.type === 'apartment') tabs.unshift({ key: 'maintenance', label: 'Maintenance' });

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: group.name,
          headerRight: () => (
            <Pressable onPress={() => router.push({ pathname: '/group/form', params: { id: group.id } })} hitSlop={8}>
              <T color={t.primary} style={{ fontWeight: '600', paddingHorizontal: 8 }}>Edit</T>
            </Pressable>
          ),
        }}
      />

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ gap: 2 }}>
            <T variant="small">{meta.emoji} {meta.label} · {group.members.length} {group.type === 'apartment' ? 'flats' : 'people'}</T>
            <T variant="big">{formatMoney(total, group.currency)}</T>
            <T variant="small">total spent</T>
          </View>
        </Row>
        <Row>
          <Button style={{ flex: 1 }} title="+ Add expense" onPress={() => router.push(`/group/${group.id}/expense`)} />
          <Button style={{ flex: 1 }} variant="secondary" title="Settle up" onPress={() => router.push(`/group/${group.id}/settle`)} />
        </Row>
      </Card>

      {group.inviteCode ? <InviteCard group={group} /> : null}

      <Segmented options={tabs} value={tab} onChange={setTab} />

      {tab === 'expenses' && <ExpenseList group={group} expenses={expenses} payments={payments} />}
      {tab === 'balances' && <Balances group={group} balances={balances} transfers={transfers} />}
      {tab === 'maintenance' && <Maintenance group={group} />}
    </Screen>
  );
}

function InviteCard({ group }: { group: Group }) {
  const t = useTheme();
  const joined = group.members.filter((m) => m.userId).length;
  const pending = group.members.filter((m) => !m.userId);
  const message = inviteMessage(group);

  const share = async () => {
    try {
      await Share.share({ message });
    } catch {
      notify('Invite', message);
    }
  };

  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ gap: 2 }}>
          <T variant="small">Invite code · {joined} of {group.members.length} joined</T>
          <T variant="title" style={{ letterSpacing: 4 }} color={t.primary}>{group.inviteCode}</T>
        </View>
      </Row>
      <Row>
        <Button small style={{ flex: 1 }} title="Invite on WhatsApp" onPress={() => openWhatsApp(message)} />
        <Button small style={{ flex: 1 }} variant="secondary" title="Share invite" onPress={share} />
      </Row>
      {pending.length > 0 && (
        <View style={{ gap: 8, marginTop: 4 }}>
          <T variant="small">Not joined yet</T>
          {pending.map((m) => (
            <Row key={m.id} style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <T>{m.name}</T>
                <T variant="small">{m.phone ?? 'No phone — add one with Edit'}</T>
              </View>
              {m.phone ? (
                <Button
                  small
                  variant="secondary"
                  title="WhatsApp"
                  onPress={() => openWhatsApp(inviteMessage(group, m.name), whatsappNumber(m.phone!, group.currency))}
                />
              ) : null}
            </Row>
          ))}
        </View>
      )}
    </Card>
  );
}

function ExpenseList({ group, expenses, payments }: { group: Group; expenses: Expense[]; payments: Payment[] }) {
  const router = useRouter();
  const t = useTheme();
  const { deletePayment } = useStore();
  const name = (id: string) => group.members.find((m) => m.id === id)?.name ?? 'Someone';

  const feed = [
    ...expenses.map((e) => ({ kind: 'expense' as const, date: e.date, createdAt: e.createdAt, e })),
    ...payments.map((p) => ({ kind: 'payment' as const, date: p.date, createdAt: p.createdAt, p })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  if (feed.length === 0) {
    return <Empty emoji="🧾" title="No expenses yet" subtitle="Tap “Add expense” to record the first one." />;
  }

  return (
    <View style={{ gap: 10 }}>
      {feed.map((item) => {
        if (item.kind === 'expense') {
          const { e } = item;
          const cat = categoryMeta(e.category);
          return (
            <Card key={e.id} onPress={() => router.push({ pathname: '/group/[id]/expense', params: { id: group.id, expenseId: e.id } })}>
              <Row>
                <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: t.chip, alignItems: 'center', justifyContent: 'center' }}>
                  <T style={{ fontSize: 20 }}>{cat.emoji}</T>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="heading" numberOfLines={1}>{e.title}</T>
                  <T variant="small">{name(e.paidBy)} paid · {formatDate(e.date)}</T>
                </View>
                <T variant="heading">{formatMoney(e.amount, group.currency)}</T>
              </Row>
            </Card>
          );
        }
        const { p } = item;
        return (
          <Card
            key={p.id}
            style={{ backgroundColor: t.primarySoft }}
            onPress={async () => {
              if (await confirm('Delete payment?', `${name(p.from)} → ${name(p.to)} ${formatMoney(p.amount, group.currency)}`)) {
                deletePayment(p.id);
              }
            }}
          >
            <Row>
              <T style={{ fontSize: 20, width: 40, textAlign: 'center' }}>🤝</T>
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="heading" numberOfLines={1}>{name(p.from)} paid {name(p.to)}</T>
                <T variant="small">Settlement · {formatDate(p.date)}</T>
              </View>
              <T variant="heading" color={t.positive}>{formatMoney(p.amount, group.currency)}</T>
            </Row>
          </Card>
        );
      })}
    </View>
  );
}

function Balances({
  group,
  balances,
  transfers,
}: {
  group: Group;
  balances: Record<string, number>;
  transfers: { from: string; to: string; amount: number }[];
}) {
  const router = useRouter();
  const t = useTheme();
  const name = (id: string) => group.members.find((m) => m.id === id)?.name ?? 'Someone';
  const fmt = (n: number) => formatMoney(n, group.currency);

  const shareSummary = async () => {
    const lines = [
      `QBook · ${group.name}`,
      '',
      ...group.members.map((m) => {
        const b = balances[m.id] ?? 0;
        return `${m.name}: ${b > 0 ? `gets back ${fmt(b)}` : b < 0 ? `owes ${fmt(-b)}` : 'settled up'}`;
      }),
      '',
      transfers.length ? 'To settle:' : 'Everyone is settled up 🎉',
      ...transfers.map((x) => `• ${name(x.from)} pays ${name(x.to)} ${fmt(x.amount)}`),
    ];
    const message = lines.join('\n');
    try {
      await Share.share({ message });
    } catch {
      notify('Summary', message);
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <Card>
        <T variant="heading">Who stands where</T>
        {group.members.map((m) => {
          const b = balances[m.id] ?? 0;
          return (
            <Row key={m.id} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
              <T>{m.name}</T>
              <T color={b > 0 ? t.positive : b < 0 ? t.negative : t.muted} style={{ fontWeight: '600' }}>
                {b > 0 ? `gets back ${fmt(b)}` : b < 0 ? `owes ${fmt(-b)}` : 'settled up'}
              </T>
            </Row>
          );
        })}
      </Card>

      <Card>
        <T variant="heading">Suggested payments</T>
        {transfers.length === 0 ? (
          <T variant="muted">Everyone is settled up 🎉</T>
        ) : (
          transfers.map((x) => (
            <Row key={`${x.from}-${x.to}`} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
              <View style={{ flex: 1 }}>
                <T>{name(x.from)} → {name(x.to)}</T>
                <T variant="heading">{fmt(x.amount)}</T>
              </View>
              <Button
                small
                variant="secondary"
                title="Record"
                onPress={() =>
                  router.push({
                    pathname: '/group/[id]/settle',
                    params: { id: group.id, from: x.from, to: x.to, amount: String(x.amount) },
                  })
                }
              />
            </Row>
          ))
        )}
      </Card>

      <Button variant="ghost" title="Share summary" onPress={shareSummary} />
    </View>
  );
}

function Maintenance({ group }: { group: Group }) {
  const router = useRouter();
  const t = useTheme();
  const { data, setMaintenancePaid } = useStore();
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const due = group.maintenanceAmount ?? 0;

  if (!due) {
    return (
      <Card>
        <Empty emoji="🏢" title="Set monthly maintenance" subtitle="Add the amount each flat pays per month to track collections." />
        <Button title="Set amount" onPress={() => router.push({ pathname: '/group/form', params: { id: group.id } })} />
      </Card>
    );
  }

  const paidOn = (memberId: string) => data.maintenancePaid[maintenanceKey(group.id, month, memberId)];
  const paidCount = group.members.filter((m) => paidOn(m.id)).length;
  const collected = paidCount * due;
  const expected = group.members.length * due;
  const allTime =
    Object.keys(data.maintenancePaid).filter((k) => k.startsWith(`${group.id}|`)).length * due;
  const spent = data.expenses.filter((e) => e.groupId === group.id).reduce((a, e) => a + e.amount, 0);

  return (
    <View style={{ gap: 10 }}>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Button small variant="ghost" title="‹" onPress={() => setMonth(shiftMonth(month, -1))} />
          <T variant="heading">{formatMonth(month)}</T>
          <Button small variant="ghost" title="›" onPress={() => setMonth(shiftMonth(month, 1))} />
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <View>
            <T variant="small">Collected</T>
            <T variant="title" color={t.positive}>{formatMoney(collected, group.currency)}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T variant="small">Pending</T>
            <T variant="title" color={expected - collected ? t.negative : t.muted}>
              {formatMoney(expected - collected, group.currency)}
            </T>
          </View>
        </Row>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: t.chip, overflow: 'hidden' }}>
          <View style={{ width: `${expected ? (collected / expected) * 100 : 0}%`, height: '100%', backgroundColor: t.positive }} />
        </View>
        <T variant="small">{paidCount} of {group.members.length} flats paid · {formatMoney(due, group.currency)} each</T>
      </Card>

      <Card>
        <T variant="heading">Flats</T>
        <T variant="small">Tap a flat to mark it paid or unpaid.</T>
        {group.members.map((m) => {
          const p = paidOn(m.id);
          return (
            <Pressable
              key={m.id}
              onPress={() => setMaintenancePaid(group.id, month, m.id, p ? null : todayISO())}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <Row style={{ justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderColor: t.border }}>
                <T>{m.name}</T>
                <View
                  style={{
                    paddingVertical: 4,
                    paddingHorizontal: 10,
                    borderRadius: 999,
                    backgroundColor: p ? t.primarySoft : t.negativeSoft,
                  }}
                >
                  <T variant="small" color={p ? t.positive : t.negative} style={{ fontWeight: '600' }}>
                    {p ? `Paid · ${formatDate(p)}` : 'Unpaid'}
                  </T>
                </View>
              </Row>
            </Pressable>
          );
        })}
      </Card>

      <Card>
        <T variant="heading">Society fund</T>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="muted">Maintenance collected (all months)</T>
          <T>{formatMoney(allTime, group.currency)}</T>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="muted">Expenses recorded</T>
          <T>{formatMoney(spent, group.currency)}</T>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="heading">Balance</T>
          <T variant="heading" color={allTime - spent >= 0 ? t.positive : t.negative}>
            {formatMoney(allTime - spent, group.currency)}
          </T>
        </Row>
      </Card>
    </View>
  );
}
