import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, Empty, Row, Screen, T } from '@/components/ui';
import { takePendingInvite } from '@/lib/invite';
import { GROUP_TYPES, groupTypeMeta } from '@/lib/meta';
import { formatMoney } from '@/lib/money';
import { computeBalances, simplifyDebts } from '@/lib/split';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { GroupType } from '@/lib/types';

export default function Home() {
  const { data } = useStore();
  const router = useRouter();
  const t = useTheme();

  // Opened a join link while signed out: carry on to the join screen now.
  useEffect(() => {
    const code = takePendingInvite();
    if (code) router.push({ pathname: '/join', params: { code } });
  }, [router]);

  const newGroup = (type?: GroupType) =>
    router.push(type ? { pathname: '/group/form', params: { type } } : '/group/form');

  const groups = data.groups.map((g) => {
    const expenses = data.expenses.filter((e) => e.groupId === g.id);
    const payments = data.payments.filter((p) => p.groupId === g.id);
    const total = expenses.reduce((a, e) => a + e.amount, 0);
    const pending = simplifyDebts(computeBalances(g.members.map((m) => m.id), expenses, payments)).length;
    return { g, total, pending, count: expenses.length };
  });

  return (
    <Screen>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => router.push('/account')} hitSlop={8} accessibilityLabel="Account">
              <T color={t.primary} style={{ fontWeight: '600', paddingHorizontal: 8 }}>Account</T>
            </Pressable>
          ),
        }}
      />
      <View style={{ gap: 4 }}>
        <T variant="big">Split it simply.</T>
        <T variant="muted">Trips, shared bills and apartment maintenance — all in one book.</T>
      </View>

      {groups.length === 0 ? (
        <Card>
          <Empty emoji="📒" title="No groups yet" subtitle="Start by creating a group for what you want to share." />
          <View style={{ gap: 10 }}>
            {GROUP_TYPES.slice(0, 3).map((gt) => (
              <Card key={gt.key} onPress={() => newGroup(gt.key)}>
                <Row>
                  <T style={{ fontSize: 26 }}>{gt.emoji}</T>
                  <View style={{ flex: 1 }}>
                    <T variant="heading">{gt.label}</T>
                    <T variant="muted">{gt.hint}</T>
                  </View>
                  <T variant="muted">›</T>
                </Row>
              </Card>
            ))}
            <Button variant="secondary" title="Join a group with a code" onPress={() => router.push('/join')} />
          </View>
        </Card>
      ) : (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="title">Your groups</T>
            <Row>
              <Button small variant="secondary" title="Join" onPress={() => router.push('/join')} />
              <Button small title="+ New group" onPress={() => newGroup()} />
            </Row>
          </Row>
          {groups.map(({ g, total, pending, count }) => {
            const meta = groupTypeMeta(g.type);
            return (
              <Card key={g.id} onPress={() => router.push(`/group/${g.id}`)}>
                <Row>
                  <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: t.chip, alignItems: 'center', justifyContent: 'center' }}>
                    <T style={{ fontSize: 22 }}>{meta.emoji}</T>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="heading" numberOfLines={1}>{g.name}</T>
                    <T variant="small">
                      {meta.label} · {g.members.length} {g.type === 'apartment' ? 'flats' : 'people'} · {count} expenses
                    </T>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <T variant="heading">{formatMoney(total, g.currency)}</T>
                    <T variant="small" color={pending ? t.negative : t.positive}>
                      {pending ? `${pending} to settle` : 'All settled'}
                    </T>
                  </View>
                </Row>
              </Card>
            );
          })}
        </>
      )}
    </Screen>
  );
}
