import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { AuthProvider, useAuth } from '@/lib/auth';
import '@/lib/invite'; // remembers a join link's code before sign-in redirects away
import { StoreProvider } from '@/lib/store';
import { useTheme } from '@/lib/theme';

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="auto" />
      <AppStack />
    </AuthProvider>
  );
}

function AppStack() {
  const t = useTheme();
  const { ready, session, userId, displayName } = useAuth();

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
        <ActivityIndicator />
      </View>
    );
  }

  // Signed in and has told us their name -> the app; otherwise the sign-in flow.
  const signedIn = !!session && !!displayName;

  return (
    <StoreProvider userId={signedIn ? userId : null}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: t.card },
          headerTintColor: t.text,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: t.bg },
        }}
      >
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="index" options={{ title: 'QBook' }} />
          <Stack.Screen name="account" options={{ title: 'Account', presentation: 'modal' }} />
          <Stack.Screen name="join" options={{ title: 'Join a group', presentation: 'modal' }} />
          <Stack.Screen name="group/form" options={{ title: 'Group', presentation: 'modal' }} />
          <Stack.Screen name="group/[id]/index" options={{ title: '' }} />
          <Stack.Screen name="group/[id]/expense" options={{ title: 'Expense', presentation: 'modal' }} />
          <Stack.Screen name="group/[id]/settle" options={{ title: 'Settle up', presentation: 'modal' }} />
        </Stack.Protected>
      </Stack>
    </StoreProvider>
  );
}
