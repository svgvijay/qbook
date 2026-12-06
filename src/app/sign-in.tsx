import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Field, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';

type Step = 'email' | 'code';

export default function SignIn() {
  const t = useTheme();
  const { session, sendCode, verifyCode, setDisplayName } = useAuth();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<string | null>, onOk?: () => void) => {
    setBusy(true);
    setError(null);
    const err = await fn();
    setBusy(false);
    if (err) setError(err);
    else onOk?.();
  };

  const header = (
    <View style={{ gap: 6, alignItems: 'center', paddingTop: 48, paddingBottom: 8 }}>
      <T style={{ fontSize: 48 }}>📒</T>
      <T variant="big">QBook</T>
      <T variant="muted" style={{ textAlign: 'center' }}>Trips, shared bills and apartment maintenance — split simply.</T>
    </View>
  );

  if (!isSupabaseConfigured) {
    return (
      <Screen>
        {header}
        <Card>
          <T variant="heading">Server not configured</T>
          <T variant="muted">
            Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to the .env file, then restart the app.
            See SETUP.md for the steps.
          </T>
        </Card>
      </Screen>
    );
  }

  // Signed in but no name yet: ask once.
  if (session) {
    return (
      <Screen>
        {header}
        <Card>
          <T variant="heading">What should friends call you?</T>
          <Field placeholder="Your name" value={name} onChangeText={setName} autoFocus onSubmitEditing={() => name.trim() && run(() => setDisplayName(name))} />
          {error ? <T variant="small" color={t.negative}>{error}</T> : null}
          <Button title="Continue" disabled={!name.trim() || busy} onPress={() => run(() => setDisplayName(name))} />
        </Card>
      </Screen>
    );
  }

  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());

  return (
    <Screen>
      {header}
      {step === 'email' ? (
        <Card>
          <T variant="heading">Sign in or create an account</T>
          <T variant="muted">We’ll email you a 6-digit code. No password needed.</T>
          <Field
            placeholder="you@example.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            onSubmitEditing={() => emailOk && run(() => sendCode(email), () => setStep('code'))}
          />
          {error ? <T variant="small" color={t.negative}>{error}</T> : null}
          <Button
            title={busy ? 'Sending…' : 'Send code'}
            disabled={!emailOk || busy}
            onPress={() => run(() => sendCode(email), () => setStep('code'))}
          />
        </Card>
      ) : (
        <Card>
          <T variant="heading">Check your email</T>
          <T variant="muted">Enter the code we sent to {email.trim()}.</T>
          <Field
            placeholder="123456"
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 8))}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            autoFocus
            style={{ fontSize: 24, letterSpacing: 6, textAlign: 'center' }}
          />
          {error ? <T variant="small" color={t.negative}>{error}</T> : null}
          <Button title={busy ? 'Checking…' : 'Verify'} disabled={code.length < 6 || busy} onPress={() => run(() => verifyCode(email, code))} />
          <Button
            variant="ghost"
            title="Use a different email"
            onPress={() => {
              setStep('email');
              setCode('');
              setError(null);
            }}
          />
        </Card>
      )}
    </Screen>
  );
}
