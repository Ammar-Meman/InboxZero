import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as WebBrowser from "expo-web-browser";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { AlertSoundSection } from "../components/AlertSoundSection";
import { TopBar } from "../components/TopBar";
import type { EmailAccount } from "../lib/types";
import { colors, fontSize, spacing } from "../lib/theme";

interface Props {
  onOpenDrawer: () => void;
  onAccountsChanged?: () => void;
}

export function AccountsScreen({ onOpenDrawer, onAccountsChanged }: Props) {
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
      await fetchAccounts();
      onAccountsChanged?.();
    } catch (err: any) {
      Alert.alert("Error", err.message);
    }
  };

  const syncAccount = async (id: string) => {
    setSyncing(id);
    try {
      await api(`/accounts/${id}/sync`, { method: "POST" });
      Alert.alert("Sync started", "Emails are being imported in the background.");
      onAccountsChanged?.();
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

  const renderAccount = ({ item }: { item: EmailAccount }) => {
    const isConnected = item.status === "CONNECTED";
    return (
      <View style={styles.accountCard}>
        <View style={styles.accountInfo}>
          <Text style={styles.accountEmail}>{item.emailAddress}</Text>
          <View style={styles.statusRow}>
            <Ionicons
              name={isConnected ? "checkmark-circle" : "alert-circle-outline"}
              size={14}
              color={isConnected ? colors.primary : colors.warning}
              style={{ marginRight: 5 }}
            />
            <Text
              style={[
                styles.accountStatus,
                isConnected ? styles.connected : styles.reauth,
              ]}
            >
              {isConnected ? "Connected" : "Needs re-auth"}
            </Text>
          </View>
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
            <ActivityIndicator color={colors.accentText} size="small" />
          ) : (
            <View style={styles.syncInner}>
              <Ionicons
                name="sync-outline"
                size={15}
                color={colors.accentText}
                style={{ marginRight: 4 }}
              />
              <Text style={styles.syncText}>Sync</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <TopBar title="Settings" onOpenDrawer={onOpenDrawer} />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accentText} size="large" />
        </View>
      ) : (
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
              tintColor={colors.accentText}
            />
          }
          ListHeaderComponent={
            <Text style={styles.sectionHeader}>Connected Gmail Accounts</Text>
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>No accounts connected yet.</Text>
          }
          ListFooterComponent={
            <View style={styles.footer}>
              <TouchableOpacity
                style={styles.connectButton}
                onPress={connectAccount}
              >
                <Ionicons
                  name="add-outline"
                  size={20}
                  color="#ffffff"
                  style={{ marginRight: 6 }}
                />
                <Text style={styles.connectText}>Connect Gmail Account</Text>
              </TouchableOpacity>

              <AlertSoundSection />

              <TouchableOpacity
                style={styles.logoutButton}
                onPress={handleLogout}
              >
                <Ionicons
                  name="log-out-outline"
                  size={18}
                  color={colors.danger}
                  style={{ marginRight: 6 }}
                />
                <Text style={styles.logoutText}>Log Out</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  list: { padding: spacing.md, paddingBottom: 80 },
  sectionHeader: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "700",
    marginBottom: spacing.sm,
  },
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
  accountEmail: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "600",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: spacing.xs,
  },
  accountStatus: { fontSize: fontSize.sm },
  connected: { color: colors.primary },
  reauth: { color: colors.warning },
  meta: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    marginTop: spacing.xs,
  },
  syncButton: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 8,
    paddingHorizontal: spacing.md - 2,
    paddingVertical: spacing.sm,
  },
  syncInner: {
    flexDirection: "row",
    alignItems: "center",
  },
  syncText: { color: colors.accentText, fontSize: fontSize.sm, fontWeight: "600" },
  footer: { marginTop: spacing.sm },
  connectButton: {
    flexDirection: "row",
    backgroundColor: colors.accent,
    borderRadius: 10,
    padding: spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  connectText: { color: "#ffffff", fontSize: fontSize.md, fontWeight: "600" },
  logoutButton: {
    flexDirection: "row",
    marginTop: spacing.lg,
    padding: spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutText: { color: colors.danger, fontSize: fontSize.md, fontWeight: "600" },
  emptyText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
    marginVertical: spacing.lg,
  },
});
