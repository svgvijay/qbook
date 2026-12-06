import { useState } from 'react';
import { Button, Card, confirm, Field, notify, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';

export default function Account() {
  const { email, displayName, setDisplayName, signOut } = useAuth();
  const [name, setName] = useState(displayName);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const err = await setDisplayName(name);
    setBusy(false);
    notify(err ? 'Could not save' : 'Saved', err ?? 'Your name was updated.');
  };

  return (
    <Screen>
      <Card>
        <T variant="small">Signed in as</T>
        <T variant="heading">{email}</T>
      </Card>
      <Field label="Your name" value={name} onChangeText={setName} />
      <T variant="small">Your name inside each group is set per group — edit the group to change it there.</T>
      <Button title="Save name" disabled={busy || !name.trim() || name.trim() === displayName} onPress={save} />
      <Button
        title="Sign out"
        variant="danger"
        onPress={async () => {
          if (await confirm('Sign out?', 'You can sign back in with your email any time.', 'Sign out')) signOut();
        }}
      />
    </Screen>
  );
}
