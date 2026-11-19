import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from "react-native";
import * as WebBrowser from "expo-web-browser";
import { useFocusEffect } from "@react-navigation/native";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import type { EmailAccount } from "../lib/types";
import { colors, fontSize, spacing } from "../lib/theme";

export function AccountsScreen() {
  const { logout } = useAuth();
  const [accounts, setAccounts] = useState<EmailAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncing, setSyncing] = useState<string | null>(null);

  const fetchAccounts = useCallback(async () => {
    try {
      const res = await api<{ accounts: EmailAccount[] }>("/accounts");
      setAccounts(res.accounts);
    } catch (err: any) {
      Alert.alert("Error", err.message);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      fetchAccounts();
    }, [fetchAccounts]),
  );

  const connectAccount = async () => {
    try {
      const res = await api<{ authorizationUrl: string }>(
        "/accounts/google/connect",
        { method: "POST" },
      );
      await WebBrowser.openBrowserAsync(res.authorizationUrl);
      // Refresh after the browser closes.
      fetchAccounts();
    } catch (err: any) {
      Alert.alert("Error", err.message);
    }
  };

  const syncAccount = async (id: string) => {
    setSyncing(id);
    try {
      await api(`/accounts/${id}/sync`, { method: "POST" });
      Alert.alert("Sync started", "Emails are being imported in the background.");
    } catch (err: any) {
      Alert.alert("Sync failed", err.message);
    }
    setSyncing(null);
  };

  const handleLogout = () => {
    Alert.alert("Log out", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: logout },
    ]);
  };

  const renderAccount = ({ item }: { item: EmailAccount }) => (
    <View style={styles.accountCard}>
      <View style={styles.accountInfo}>
        <Text style={styles.accountEmail}>{item.emailAddress}</Text>
        <Text
          style={[
            styles.accountStatus,
            item.status === "CONNECTED" ? styles.connected : styles.reauth,
          ]}
        >
          {item.status === "CONNECTED" ? "● Connected" : "⚠ Needs re-auth"}
        </Text>
        {item.lastSyncedAt && (
          <Text style={styles.meta}>
            Last synced:{" "}
            {new Date(item.lastSyncedAt).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>
        )}
      </View>
      <TouchableOpacity
        style={styles.syncButton}
        onPress={() => syncAccount(item.id)}
        disabled={syncing === item.id}
      >
        {syncing === item.id ? (
          <ActivityIndicator color={colors.primary} size="small" />
        ) : (
          <Text style={styles.syncText}>Sync</Text>
        )}
      </TouchableOpacity>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={accounts}
        keyExtractor={(a) => a.id}
        renderItem={renderAccount}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchAccounts();
            }}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <Text style={styles.emptyText}>No accounts connected yet.</Text>
        }
        ListFooterComponent={
          <View style={styles.footer}>
            <TouchableOpacity style={styles.connectButton} onPress={connectAccount}>
              <Text style={styles.connectText}>+ Connect Gmail Account</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
              <Text style={styles.logoutText}>Log Out</Text>
            </TouchableOpacity>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.bg },
  list: { padding: spacing.md, paddingBottom: 100 },
  accountCard: {
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  accountInfo: { flex: 1, marginRight: spacing.md },
  accountEmail: { color: colors.text, fontSize: fontSize.md, fontWeight: "600" },
  accountStatus: { fontSize: fontSize.sm, marginTop: spacing.xs },
  connected: { color: colors.primary },
  reauth: { color: colors.warning },
  meta: { color: colors.textMuted, fontSize: fontSize.xs, marginTop: spacing.xs },
  syncButton: {
    backgroundColor: colors.cardBorder,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  syncText: { color: colors.primary, fontSize: fontSize.sm, fontWeight: "600" },
  footer: { marginTop: spacing.lg },
  connectButton: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    padding: spacing.md,
    alignItems: "center",
  },
  connectText: { color: colors.bg, fontSize: fontSize.md, fontWeight: "700" },
  logoutButton: {
    marginTop: spacing.md,
    padding: spacing.md,
    alignItems: "center",
  },
  logoutText: { color: colors.danger, fontSize: fontSize.md },
  emptyText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
    marginTop: spacing.xl,
  },
});

