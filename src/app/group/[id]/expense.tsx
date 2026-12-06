import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, Chip, confirm, Empty, Field, Row, Screen, Segmented, T, Wrap } from '@/components/ui';
import { CATEGORIES, isValidDate, todayISO } from '@/lib/meta';
import { formatMoney, minorToInput, parseMoney } from '@/lib/money';
import { computeShares, validateSplit } from '@/lib/split';
import { uid, useGroupData, useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { GroupType, Split, SplitMode } from '@/lib/types';

const MODES: { key: SplitMode; label: string }[] = [
  { key: 'equal', label: 'Equally' },
  { key: 'exact', label: 'Exact' },
  { key: 'percent', label: '%' },
  { key: 'shares', label: 'Shares' },
];

function defaultCategory(type?: GroupType) {
  if (type === 'trip') return 'food';
  if (type === 'apartment') return 'maintenance';
  if (type === 'bills') return 'utilities';
  return 'other';
}

export default function ExpenseForm() {
  const { id, expenseId } = useLocalSearchParams<{ id: string; expenseId?: string }>();
  const router = useRouter();
  const t = useTheme();
  const { group, expenses } = useGroupData(id);
  const { saveExpense, deleteExpense } = useStore();
  const existing = expenses.find((e) => e.id === expenseId);
  const members = group?.members ?? [];

  const [title, setTitle] = useState(existing?.title ?? '');
  const [amountText, setAmountText] = useState(existing ? minorToInput(existing.amount) : '');
  const [paidBy, setPaidBy] = useState(existing?.paidBy ?? members[0]?.id ?? '');
  const [category, setCategory] = useState(existing?.category ?? defaultCategory(group?.type));
  const [date, setDate] = useState(existing?.date ?? todayISO());
  const [note, setNote] = useState(existing?.note ?? '');
  const [mode, setMode] = useState<SplitMode>(existing?.split.mode ?? 'equal');
  const [included, setIncluded] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      members.map((m) => [m.id, existing?.split.mode === 'equal' ? (existing.split.values[m.id] ?? 0) > 0 : true]),
    ),
  );
  const [inputs, setInputs] = useState<Record<string, string>>(() => {
    if (!existing || existing.split.mode === 'equal') return {};
    const { mode: m, values } = existing.split;
    return Object.fromEntries(
      members.map((x) => {
        const v = values[x.id] ?? 0;
        return [x.id, v ? (m === 'exact' ? minorToInput(v) : String(v)) : ''];
      }),
    );
  });
  const [submitted, setSubmitted] = useState(false);

  if (!group) {
    return (
      <Screen>
        <Empty emoji="🔍" title="Group not found" />
      </Screen>
    );
  }

  const fmt = (n: number) => formatMoney(n, group.currency);
  const amount = parseMoney(amountText);

  const changeMode = (m: SplitMode) => {
    setMode(m);
    setInputs(m === 'shares' ? Object.fromEntries(members.map((x) => [x.id, '1'])) : {});
  };

  // Build the split from the form, tracking unparseable inputs.
  let badInput = false;
  const values: Record<string, number> = {};
  for (const m of members) {
    if (mode === 'equal') {
      values[m.id] = included[m.id] ? 1 : 0;
      continue;
    }
    const raw = (inputs[m.id] ?? '').trim();
    if (!raw) {
      values[m.id] = 0;
      continue;
    }
    const n = mode === 'exact' ? parseMoney(raw) : Number(raw);
    if (n === null || !Number.isFinite(n) || n < 0) {
      badInput = true;
      values[m.id] = 0;
    } else values[m.id] = n;
  }
  const split: Split = { mode, values };
  const splitError = amount ? validateSplit(amount, split) : null;
  const shares = amount && !splitError ? computeShares(amount, split) : {};

  const splitErrorText = badInput
    ? 'Some values are not valid numbers'
    : !splitError
      ? undefined
      : splitError.kind === 'none-selected'
        ? 'Pick at least one person to split with'
        : splitError.kind === 'exact-mismatch'
          ? `Amounts add up to ${fmt(splitError.sum)} — ${amount! - splitError.sum > 0 ? `${fmt(amount! - splitError.sum)} left` : `${fmt(splitError.sum - amount!)} over`}`
          : `Percentages add up to ${Math.round(splitError.sum * 100) / 100}% (need 100%)`;

  const errors = {
    title: !title.trim() ? 'What was this for?' : undefined,
    amount: !amount ? 'Enter an amount greater than 0' : undefined,
    date: !isValidDate(date) ? 'Use the format YYYY-MM-DD' : undefined,
    split: amount ? splitErrorText : undefined,
  };
  const hasErrors = Object.values(errors).some(Boolean) || !paidBy;

  const save = () => {
    setSubmitted(true);
    if (hasErrors || !amount) return;
    saveExpense({
      id: existing?.id ?? uid(),
      groupId: group.id,
      title: title.trim(),
      amount,
      paidBy,
      split,
      category,
      date,
      note: note.trim() || undefined,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    });
    router.back();
  };

  const remove = async () => {
    if (!existing) return;
    if (await confirm('Delete expense?', `"${existing.title}" will be removed.`)) {
      deleteExpense(existing.id);
      router.back();
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? 'Edit expense' : 'Add expense' }} />

      <Field label="Description" placeholder="e.g. Dinner at beach shack" value={title} onChangeText={setTitle} error={submitted ? errors.title : undefined} />
      <Field
        label={`Amount (${group.currency})`}
        placeholder="0.00"
        keyboardType="decimal-pad"
        value={amountText}
        onChangeText={setAmountText}
        error={submitted ? errors.amount : undefined}
        style={{ fontSize: 22, fontWeight: '600' }}
      />

      <View style={{ gap: 8 }}>
        <T variant="small">Paid by</T>
        <Wrap>
          {members.map((m) => (
            <Chip key={m.id} label={m.name} selected={paidBy === m.id} onPress={() => setPaidBy(m.id)} />
          ))}
        </Wrap>
      </View>

      <Card>
        <T variant="heading">Split</T>
        <Segmented options={MODES} value={mode} onChange={changeMode} />
        {members.map((m) => {
          const share = shares[m.id];
          if (mode === 'equal') {
            const on = !!included[m.id];
            return (
              <Pressable key={m.id} onPress={() => setIncluded({ ...included, [m.id]: !on })}>
                <Row style={{ justifyContent: 'space-between', paddingVertical: 6 }}>
                  <Row>
                    <View
                      style={{
                        width: 22, height: 22, borderRadius: 6, borderWidth: 2,
                        borderColor: on ? t.primary : t.border, backgroundColor: on ? t.primary : 'transparent',
                        alignItems: 'center', justifyContent: 'center',
                      }}
                    >
                      {on ? <T color={t.onPrimary} style={{ fontSize: 13, fontWeight: '700' }}>✓</T> : null}
                    </View>
                    <T>{m.name}</T>
                  </Row>
                  <T variant="muted">{share ? fmt(share) : '—'}</T>
                </Row>
              </Pressable>
            );
          }
          return (
            <Row key={m.id} style={{ justifyContent: 'space-between' }}>
              <T style={{ flex: 1 }}>{m.name}</T>
              <View style={{ width: 110 }}>
                <Field
                  keyboardType="decimal-pad"
                  placeholder={mode === 'exact' ? '0.00' : mode === 'percent' ? '0 %' : '0'}
                  value={inputs[m.id] ?? ''}
                  onChangeText={(v) => setInputs({ ...inputs, [m.id]: v })}
                  style={{ paddingVertical: 8, textAlign: 'right' }}
                />
              </View>
              {mode !== 'exact' && (
                <T variant="muted" style={{ width: 90, textAlign: 'right' }}>{share ? fmt(share) : '—'}</T>
              )}
            </Row>
          );
        })}
        {errors.split ? <T variant="small" color={t.negative}>{errors.split}</T> : null}
      </Card>

      <View style={{ gap: 8 }}>
        <T variant="small">Category</T>
        <Wrap>
          {CATEGORIES.map((c) => (
            <Chip key={c.key} label={`${c.emoji} ${c.label}`} selected={category === c.key} onPress={() => setCategory(c.key)} />
          ))}
        </Wrap>
      </View>

      <Field label="Date" placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} error={submitted ? errors.date : undefined} />
      <Field label="Note (optional)" placeholder="Anything to remember" value={note} onChangeText={setNote} multiline />

      <Button title={existing ? 'Save changes' : 'Add expense'} onPress={save} />
      {existing && <Button title="Delete expense" variant="danger" onPress={remove} />}
    </Screen>
  );
}
