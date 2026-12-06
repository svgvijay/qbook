import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, Chip, confirm, Field, notify, Row, Screen, T, Wrap } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { cleanPhone } from '@/lib/invite';
import { GROUP_TYPES } from '@/lib/meta';
import { CURRENCIES, minorToInput, parseMoney } from '@/lib/money';
import { uid, useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { GroupType, Member } from '@/lib/types';

export default function GroupForm() {
  const params = useLocalSearchParams<{ id?: string; type?: GroupType }>();
  const router = useRouter();
  const t = useTheme();
  const { data, saveGroup, deleteGroup, leaveGroup } = useStore();
  const { userId, displayName } = useAuth();
  const existing = data.groups.find((g) => g.id === params.id);
  const isCreator = !existing || existing.createdBy === userId;

  const [name, setName] = useState(existing?.name ?? '');
  const [type, setType] = useState<GroupType>(existing?.type ?? params.type ?? 'trip');
  const [currency, setCurrency] = useState(existing?.currency ?? 'INR');
  // A new group starts with you in it, linked to your account.
  const [members, setMembers] = useState<Member[]>(
    existing?.members ?? [{ id: uid(), name: displayName, userId }],
  );
  const [newMember, setNewMember] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [maintText, setMaintText] = useState(
    existing?.maintenanceAmount ? minorToInput(existing.maintenanceAmount) : '',
  );
  const [submitted, setSubmitted] = useState(false);

  const isApartment = type === 'apartment';
  const minMembers = isApartment ? 1 : 2;
  const maintenance = maintText.trim() ? parseMoney(maintText) : undefined;

  const errors = {
    name: !name.trim() ? 'Give the group a name' : undefined,
    members: members.length < minMembers ? `Add at least ${minMembers} ${isApartment ? 'flat' : 'people'}` : undefined,
    maint: maintenance === null ? 'Enter a valid amount' : undefined,
    phone: members.some((m) => cleanPhone(m.phone ?? '') === undefined) ? 'Fix the phone numbers marked in red' : undefined,
  };
  const hasErrors = Object.values(errors).some(Boolean);

  const addMember = () => {
    const n = newMember.trim();
    if (!n) return;
    if (members.some((m) => m.name.toLowerCase() === n.toLowerCase())) {
      notify('Already added', `${n} is already in this group.`);
      return;
    }
    const phone = cleanPhone(newPhone);
    if (phone === undefined) {
      notify('Check the phone number', 'Use digits only, with the country code, e.g. +91 98765 43210.');
      return;
    }
    setMembers([...members, { id: uid(), name: n, phone }]);
    setNewMember('');
    setNewPhone('');
  };

  const removeMember = (m: Member) => {
    if (m.userId) {
      notify(
        "Can't remove",
        m.userId === userId
          ? 'This is you. To leave the group, use "Leave group" below.'
          : `${m.name} has joined with their own account. They can leave from their device.`,
      );
      return;
    }
    const used =
      data.expenses.some((e) => e.paidBy === m.id || (e.split.values[m.id] ?? 0) > 0) ||
      data.payments.some((p) => p.from === m.id || p.to === m.id);
    if (used) {
      notify("Can't remove", `${m.name} is part of existing expenses or payments. Remove those first.`);
      return;
    }
    setMembers(members.filter((x) => x.id !== m.id));
  };

  const save = () => {
    setSubmitted(true);
    if (hasErrors) return;
    const cleaned = members.map((m) => ({ ...m, name: m.name.trim() || 'Unnamed', phone: cleanPhone(m.phone ?? '') ?? null }));
    const id = existing?.id ?? uid();
    saveGroup({
      id,
      name: name.trim(),
      type,
      currency,
      members: cleaned,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      maintenanceAmount: isApartment && maintenance ? maintenance : undefined,
    });
    if (existing) router.back();
    else router.replace(`/group/${id}`);
  };

  const remove = async () => {
    if (!existing) return;
    const ok = await confirm('Delete group?', `"${existing.name}" and all its expenses will be deleted.`);
    if (!ok) return;
    deleteGroup(existing.id);
    router.dismissAll();
  };

  const leave = async () => {
    if (!existing) return;
    const ok = await confirm('Leave group?', `You'll no longer see "${existing.name}". Its expenses stay for the others.`, 'Leave');
    if (!ok) return;
    const err = await leaveGroup(existing.id);
    if (err) notify('Could not leave', err);
    else router.dismissAll();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? 'Edit group' : 'New group' }} />

      <Field
        label="Group name"
        placeholder={isApartment ? 'e.g. Green Park Residency' : 'e.g. Goa Trip 2026'}
        value={name}
        onChangeText={setName}
        error={submitted ? errors.name : undefined}
      />

      <View style={{ gap: 8 }}>
        <T variant="small">Type</T>
        <Wrap>
          {GROUP_TYPES.map((gt) => (
            <Chip key={gt.key} label={`${gt.emoji} ${gt.label}`} selected={type === gt.key} onPress={() => setType(gt.key)} />
          ))}
        </Wrap>
      </View>

      <View style={{ gap: 8 }}>
        <T variant="small">Currency</T>
        <Wrap>
          {CURRENCIES.map((c) => (
            <Chip key={c} label={c} selected={currency === c} onPress={() => setCurrency(c)} />
          ))}
        </Wrap>
      </View>

      {isApartment && (
        <Field
          label={`Monthly maintenance per flat (${currency})`}
          placeholder="e.g. 2500"
          keyboardType="decimal-pad"
          value={maintText}
          onChangeText={setMaintText}
          error={submitted ? errors.maint : undefined}
        />
      )}

      <Card>
        <T variant="heading">{isApartment ? 'Flats / residents' : 'People'}</T>
        {members.length === 0 && (
          <T variant="muted">{isApartment ? 'Add each flat, e.g. "A-101 Ravi".' : 'Add yourself first, then your friends.'}</T>
        )}
        {members.length > 0 && (
          <T variant="small">Phone is optional — it lets you invite them on WhatsApp.</T>
        )}
        {members.map((m, i) => (
          <Row key={m.id}>
            <View style={{ flex: 1 }}>
              <Field
                value={m.name}
                onChangeText={(v) => setMembers(members.map((x, j) => (j === i ? { ...x, name: v } : x)))}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                placeholder="Phone"
                keyboardType="phone-pad"
                autoComplete="tel"
                value={m.phone ?? ''}
                onChangeText={(v) => setMembers(members.map((x, j) => (j === i ? { ...x, phone: v } : x)))}
                error={submitted && cleanPhone(m.phone ?? '') === undefined ? 'Invalid' : undefined}
              />
            </View>
            {m.userId ? (
              <T variant="small" color={t.positive}>{m.userId === userId ? 'You' : 'Joined'}</T>
            ) : null}
            <Pressable accessibilityLabel={`Remove ${m.name}`} onPress={() => removeMember(m)} hitSlop={8}>
              <T color={t.negative} style={{ fontSize: 18, paddingHorizontal: 6 }}>✕</T>
            </Pressable>
          </Row>
        ))}
        <Row>
          <View style={{ flex: 1 }}>
            <Field
              placeholder={members.length === 0 ? (isApartment ? 'A-101 Ravi' : 'Your name') : 'Add another'}
              value={newMember}
              onChangeText={setNewMember}
              onSubmitEditing={addMember}
              returnKeyType="done"
              submitBehavior="submit"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              placeholder="Phone (optional)"
              keyboardType="phone-pad"
              autoComplete="tel"
              value={newPhone}
              onChangeText={setNewPhone}
              onSubmitEditing={addMember}
            />
          </View>
          <Button small title="Add" variant="secondary" onPress={addMember} disabled={!newMember.trim()} />
        </Row>
        {submitted && errors.members ? <T variant="small" color={t.negative}>{errors.members}</T> : null}
        {submitted && errors.phone ? <T variant="small" color={t.negative}>{errors.phone}</T> : null}
      </Card>

      <Button title={existing ? 'Save changes' : 'Create group'} onPress={save} />
      {existing && isCreator && <Button title="Delete group" variant="danger" onPress={remove} />}
      {existing && !isCreator && <Button title="Leave group" variant="danger" onPress={leave} />}
    </Screen>
  );
}
