import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Chip, Field, Screen, T, Wrap } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { takePendingInvite } from '@/lib/invite';
import { groupTypeMeta } from '@/lib/meta';
import { useStore, type InvitePreview } from '@/lib/store';
import { useTheme } from '@/lib/theme';

const NEW = '__new__';

export default function Join() {
  const params = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const t = useTheme();
  const { displayName } = useAuth();
  const { previewInvite, joinGroup } = useStore();
  const [code, setCode] = useState(() => {
    takePendingInvite(); // already here, so home shouldn't open this screen again
    return (params.code ?? '').toUpperCase();
  });
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [choice, setChoice] = useState<string>(NEW);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lookUp = async () => {
    setBusy(true);
    setError(null);
    const res = await previewInvite(code);
    setBusy(false);
    if (res.error) return setError(res.error);
    if (!res.preview) return setError('No group found with that code. Check it and try again.');
    if (res.preview.already_member) return router.replace(`/group/${res.preview.id}`);
    setPreview(res.preview);
    // Pre-select a placeholder that matches the user's name, if any.
    const match = res.preview.members.find((m) => m.name.toLowerCase().includes(displayName.toLowerCase()));
    setChoice(match?.id ?? NEW);
  };

  const join = async () => {
    setBusy(true);
    setError(null);
    const res = await joinGroup(code, choice === NEW ? null : choice, displayName);
    setBusy(false);
    if (res.error || !res.groupId) return setError(res.error ?? 'Could not join');
    router.replace(`/group/${res.groupId}`);
  };

  if (!preview) {
    return (
      <Screen>
        <T variant="muted">Ask a group member for the 6-character invite code (shown on the group’s page).</T>
        <Field
          label="Invite code"
          placeholder="ABC123"
          value={code}
          onChangeText={(v) => setCode(v.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6))}
          autoCapitalize="characters"
          autoCorrect={false}
          autoFocus
          style={{ fontSize: 24, letterSpacing: 6, textAlign: 'center' }}
          onSubmitEditing={() => code.length === 6 && lookUp()}
        />
        {error ? <T variant="small" color={t.negative}>{error}</T> : null}
        <Button title={busy ? 'Looking up…' : 'Find group'} disabled={code.length !== 6 || busy} onPress={lookUp} />
      </Screen>
    );
  }

  const meta = groupTypeMeta(preview.type);
  return (
    <Screen>
      <Card>
        <T variant="small">{meta.emoji} {meta.label}</T>
        <T variant="title">{preview.name}</T>
      </Card>
      <View style={{ gap: 8 }}>
        <T variant="heading">Which one is you?</T>
        <T variant="muted">If someone already added you, pick your name so existing expenses are linked to you.</T>
        <Wrap>
          {preview.members.map((m) => (
            <Chip key={m.id} label={m.name} selected={choice === m.id} onPress={() => setChoice(m.id)} />
          ))}
          <Chip label={`I’m not listed — add “${displayName}”`} selected={choice === NEW} onPress={() => setChoice(NEW)} />
        </Wrap>
      </View>
      {error ? <T variant="small" color={t.negative}>{error}</T> : null}
      <Button title={busy ? 'Joining…' : 'Join group'} disabled={busy} onPress={join} />
      <Button variant="ghost" title="Use a different code" onPress={() => setPreview(null)} />
    </Screen>
  );
}
