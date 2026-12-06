import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, Empty, Field, Screen, T, Wrap } from '@/components/ui';
import { isValidDate, todayISO } from '@/lib/meta';
import { minorToInput, parseMoney } from '@/lib/money';
import { uid, useGroupData, useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

export default function Settle() {
  const params = useLocalSearchParams<{ id: string; from?: string; to?: string; amount?: string }>();
  const router = useRouter();
  const t = useTheme();
  const { group } = useGroupData(params.id);
  const { addPayment } = useStore();
  const members = group?.members ?? [];

  const [from, setFrom] = useState(params.from ?? members[0]?.id ?? '');
  const [to, setTo] = useState(params.to ?? members[1]?.id ?? '');
  const [amountText, setAmountText] = useState(params.amount ? minorToInput(Number(params.amount)) : '');
  const [date, setDate] = useState(todayISO());
  const [submitted, setSubmitted] = useState(false);

  if (!group) {
    return (
      <Screen>
        <Empty emoji="🔍" title="Group not found" />
      </Screen>
    );
  }

  const amount = parseMoney(amountText);
  const errors = {
    people: !from || !to || from === to ? 'Choose two different people' : undefined,
    amount: !amount ? 'Enter an amount greater than 0' : undefined,
    date: !isValidDate(date) ? 'Use the format YYYY-MM-DD' : undefined,
  };

  const save = () => {
    setSubmitted(true);
    if (Object.values(errors).some(Boolean) || !amount) return;
    addPayment({ id: uid(), groupId: group.id, from, to, amount, date, createdAt: new Date().toISOString() });
    router.back();
  };

  return (
    <Screen>
      <View style={{ gap: 8 }}>
        <T variant="small">Who paid</T>
        <Wrap>
          {members.map((m) => (
            <Chip key={m.id} label={m.name} selected={from === m.id} onPress={() => setFrom(m.id)} />
          ))}
        </Wrap>
      </View>
      <View style={{ gap: 8 }}>
        <T variant="small">Paid to</T>
        <Wrap>
          {members.map((m) => (
            <Chip key={m.id} label={m.name} selected={to === m.id} onPress={() => setTo(m.id)} />
          ))}
        </Wrap>
        {submitted && errors.people ? <T variant="small" color={t.negative}>{errors.people}</T> : null}
      </View>
      <Field
        label={`Amount (${group.currency})`}
        placeholder="0.00"
        keyboardType="decimal-pad"
        value={amountText}
        onChangeText={setAmountText}
        error={submitted ? errors.amount : undefined}
        style={{ fontSize: 22, fontWeight: '600' }}
      />
      <Field label="Date" placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} error={submitted ? errors.date : undefined} />
      <Button title="Record payment" onPress={save} />
    </Screen>
  );
}
