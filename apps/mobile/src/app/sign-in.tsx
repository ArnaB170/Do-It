import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View, type TextInputInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { supabase, isConfigured } from "@/lib/supabase";
import { checkCredentials, friendlyAuthError, MIN_PASSWORD, type AuthMode, type FriendlyError } from "@/lib/auth-errors";
import { Button, Card, Field } from "@/components/ui";
import { Logo } from "@/components/Logo";
import { colors, font, radius, space } from "@/lib/theme";

export default function SignIn() {
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FriendlyError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const isSignUp = mode === "sign-up";

  const switchMode = (m: AuthMode) => { setMode(m); setError(null); setNotice(null); };

  async function submit() {
    if (busy) return;
    setError(null); setNotice(null);
    const bad = checkCredentials(email, password, mode);
    if (bad) { setError(bad); return; }
    setBusy(true);
    try {
      const address = email.trim().toLowerCase();
      if (isSignUp) {
        const { data, error: err } = await supabase.auth.signUp({ email: address, password });
        if (err) { setError(friendlyAuthError(err, mode)); return; }
        // With "Confirm email" OFF (the setup we use), a session comes back and the guard switches to Tasks.
        if (!data.session) {
          if (data.user && data.user.identities?.length === 0) { setError(friendlyAuthError({ code: "user_already_exists" }, mode)); return; }
          setNotice("Account created, but it needs email confirmation first. Turn off \"Confirm email\" in Supabase, or confirm it from the email, then sign in.");
          switchModeKeepNotice("sign-in");
        }
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email: address, password });
        if (err) setError(friendlyAuthError(err, mode));
      }
    } catch (e) {
      setError(friendlyAuthError(e instanceof Error ? e : null, mode));
    } finally {
      setBusy(false);
    }
  }

  function switchModeKeepNotice(m: AuthMode) { setMode(m); setPassword(""); }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <Logo size={40} />
            <Text style={styles.brandText}>Do-It</Text>
          </View>

          <Text style={styles.title}>{isSignUp ? "Create your account" : "Welcome back"}</Text>
          <Text style={styles.sub}>Sign in or create an account to save your tasks.</Text>

          {!isConfigured && (
            <View style={styles.warn}>
              <Text style={styles.warnText}>Supabase isn't configured. Copy apps/mobile/.env.example to .env, fill in the URL and anon key, then restart Expo.</Text>
            </View>
          )}

          <Card style={{ gap: space.lg }}>
            <View style={styles.tabs} accessibilityRole="tablist">
              {(["sign-in", "sign-up"] as const).map((m) => {
                const active = mode === m;
                return (
                  <Pressable
                    key={m}
                    onPress={() => switchMode(m)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[styles.tab, active && styles.tabActive]}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>{m === "sign-in" ? "Sign in" : "Create account"}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              error={error?.field === "email" ? error.message : null}
            />
            <Field
              ref={passwordRef}
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder={isSignUp ? `At least ${MIN_PASSWORD} characters` : "Your password"}
              secureTextEntry={!show}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={isSignUp ? "new-password" : "current-password"}
              textContentType={isSignUp ? "newPassword" : "password"}
              returnKeyType="go"
              onSubmitEditing={submit}
              error={error?.field === "password" ? error.message : null}
              hint={isSignUp ? `At least ${MIN_PASSWORD} characters.` : undefined}
              right={
                <Pressable onPress={() => setShow((s) => !s)} hitSlop={10} accessibilityRole="button" accessibilityLabel={show ? "Hide password" : "Show password"}>
                  <Feather name={show ? "eye-off" : "eye"} size={18} color={colors.text2} />
                </Pressable>
              }
            />

            {error && !error.field && (
              <View style={styles.formError} accessibilityRole="alert">
                <Feather name="alert-circle" size={16} color={colors.bad} />
                <Text style={styles.formErrorText}>{error.message}</Text>
              </View>
            )}
            {notice && (
              <View style={styles.notice} accessibilityRole="alert">
                <Text style={styles.noticeText}>{notice}</Text>
              </View>
            )}

            <Button label={isSignUp ? "Create account" : "Sign in"} onPress={submit} loading={busy} disabled={!isConfigured} />
          </Card>

          <Pressable onPress={() => switchMode(isSignUp ? "sign-in" : "sign-up")} style={styles.switch} accessibilityRole="button">
            <Text style={styles.switchText}>
              {isSignUp ? "Already have an account? " : "New here? "}
              <Text style={{ color: colors.accent, fontWeight: "600" }}>{isSignUp ? "Sign in" : "Create account"}</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, justifyContent: "center", padding: space.xl, gap: space.lg, maxWidth: 480, width: "100%", alignSelf: "center" },
  brand: { flexDirection: "row", alignItems: "center", gap: space.md, marginBottom: space.sm },
  brandText: { color: colors.text, fontSize: font.size.xl, fontWeight: "700", letterSpacing: -0.3 },
  title: { color: colors.text, fontSize: font.size.xxl, fontWeight: "700", letterSpacing: -0.6 },
  sub: { color: colors.text2, fontSize: font.size.md, marginTop: -space.sm, marginBottom: space.sm },
  tabs: { flexDirection: "row", backgroundColor: colors.bg, borderRadius: radius.md, padding: 4, borderWidth: 1, borderColor: colors.border },
  tab: { flex: 1, minHeight: 40, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  tabActive: { backgroundColor: colors.elevated },
  tabText: { color: colors.text2, fontSize: font.size.sm, fontWeight: "600" },
  tabTextActive: { color: colors.text },
  formError: { flexDirection: "row", gap: space.sm, alignItems: "flex-start", backgroundColor: colors.badSoft, borderRadius: radius.sm, padding: space.md },
  formErrorText: { flex: 1, color: colors.text, fontSize: font.size.sm },
  notice: { backgroundColor: colors.accentSoft, borderRadius: radius.sm, padding: space.md },
  noticeText: { color: colors.text, fontSize: font.size.sm },
  warn: { borderColor: "rgba(217,178,111,0.35)", borderWidth: 1, borderRadius: radius.md, padding: space.md, backgroundColor: colors.accentSoft },
  warnText: { color: colors.text, fontSize: font.size.sm },
  switch: { alignSelf: "center", padding: space.sm },
  switchText: { color: colors.text2, fontSize: font.size.sm },
});
