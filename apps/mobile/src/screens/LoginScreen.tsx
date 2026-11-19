import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { useAuth } from "../context/AuthContext";
import { getApiBase, setApiBase } from "../lib/api";
import { colors, fontSize, spacing } from "../lib/theme";

export function LoginScreen() {
  const { login, signup } = useAuth();
  const [isSignUp, setIsSignUp] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getApiBase().then(setServerUrl);
  }, []);

  const handleSubmit = async () => {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      Alert.alert("Missing fields", "Please enter your email and password.");
      return;
    }

    if (isSignUp && !name.trim()) {
      Alert.alert("Missing name", "Please enter your name.");
      return;
    }

    if (isSignUp && password.length < 8) {
      Alert.alert("Password too short", "Password must be at least 8 characters.");
      return;
    }

    setLoading(true);
    try {
      if (serverUrl.trim()) {
        await setApiBase(serverUrl.trim());
      }

      if (isSignUp) {
        await signup(name.trim(), trimmedEmail, password);
      } else {
        await login(trimmedEmail, password);
      }
    } catch (err: any) {
      Alert.alert(
        isSignUp ? "Sign up failed" : "Login failed",
        err.message ?? "Check your credentials or network connection",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.inner}>
          <Text style={styles.title}>InboxZero</Text>
          <Text style={styles.subtitle}>
            {isSignUp ? "Create a new account" : "Sign in to continue"}
          </Text>

          {isSignUp && (
            <TextInput
              style={styles.input}
              placeholder="Full Name"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="words"
              value={name}
              onChangeText={setName}
            />
          )}

          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor={colors.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            value={email}
            onChangeText={setEmail}
          />

          <TextInput
            style={styles.input}
            placeholder={isSignUp ? "Password (min. 8 characters)" : "Password"}
            placeholderTextColor={colors.textMuted}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={handleSubmit}
          />

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleSubmit}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color={colors.bg} />
            ) : (
              <Text style={styles.buttonText}>
                {isSignUp ? "Create Account" : "Log In"}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.switchMode}
            onPress={() => setIsSignUp(!isSignUp)}
          >
            <Text style={styles.switchModeText}>
              {isSignUp
                ? "Already have an account? Log In"
                : "New user? Create an account"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.serverToggle}
            onPress={() => setShowServerConfig(!showServerConfig)}
          >
            <Text style={styles.serverToggleText}>
              ⚙️ {showServerConfig ? "Hide Server URL" : "Server: " + (serverUrl || "Configure")}
            </Text>
          </TouchableOpacity>

          {showServerConfig && (
            <View style={styles.serverBox}>
              <Text style={styles.serverLabel}>Backend Server URL:</Text>
              <TextInput
                style={[styles.input, styles.serverInput]}
                value={serverUrl}
                onChangeText={setServerUrl}
                placeholder="http://localhost:4000"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
  },
  inner: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
  title: {
    color: colors.primary,
    fontSize: fontSize.xxl,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: spacing.xs,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
    marginBottom: spacing.xl,
  },
  input: {
    backgroundColor: colors.card,
    color: colors.text,
    fontSize: fontSize.md,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  button: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    padding: spacing.md,
    alignItems: "center",
    marginTop: spacing.sm,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: colors.bg,
    fontSize: fontSize.lg,
    fontWeight: "700",
  },
  switchMode: {
    marginTop: spacing.md,
    alignItems: "center",
    padding: spacing.xs,
  },
  switchModeText: {
    color: colors.primary,
    fontSize: fontSize.sm,
    fontWeight: "600",
  },
  serverToggle: {
    marginTop: spacing.lg,
    alignItems: "center",
    padding: spacing.xs,
  },
  serverToggleText: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
  },
  serverBox: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.card,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  serverLabel: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    marginBottom: spacing.xs,
  },
  serverInput: {
    marginBottom: 0,
    padding: spacing.sm,
    fontSize: fontSize.sm,
  },
});
