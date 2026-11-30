import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { ResetPasswordView } from '@/features/auth/ResetPasswordView';
import { requestPasswordReset, resetPassword } from '@/services/auth';
import { useSession } from '@/services/SessionProvider';
import { colors } from '@/ui/theme';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { holdSession } = useSession();
  const params = useLocalSearchParams<{ email?: string }>();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ResetPasswordView
        initialEmail={typeof params.email === 'string' ? params.email : ''}
        requestCode={requestPasswordReset}
        reset={(email, code, password) => resetPassword(email, code, password, holdSession)}
        // Com a sessão liberada, o Stack.Protected leva para a área logada sozinho.
        onDone={() => undefined}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/sign-in'))}
      />
    </View>
  );
}
