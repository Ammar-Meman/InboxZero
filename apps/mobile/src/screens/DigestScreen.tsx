import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { api } from "../lib/api";
import type { DigestResponse, EmailSummary } from "../lib/types";
import { EmailCard } from "../components/EmailCard";
import { colors, fontSize, spacing } from "../lib/theme";

type Nav = NativeStackNavigationProp<{ EmailDetail: { id: string } }>;

const CATEGORY_EMOJI: Record<string, string> = {
  IMPORTANT: "🔴",
  NORMAL: "🔵",
  PROMOTION: "🟣",
  LOW_PRIORITY: "⚫",
};

export function DigestScreen() {
  const navigation = useNavigation<Nav>();
  const [digest, setDigest] = useState<DigestResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<DigestResponse>("/digest/today");
      setDigest(res);
    } catch (err) {
      console.warn("Failed to load digest:", err);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load]),
  );

  if (loading || !digest) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  const header = (
    <View style={styles.summarySection}>
      <Text style={styles.dateText}>📅 {digest.date}</Text>

      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>{digest.total}</Text>
          <Text style={styles.statLabel}>Total</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: colors.primary }]}>{digest.unread}</Text>
          <Text style={styles.statLabel}>Unread</Text>
        </View>
      </View>

      <View style={styles.countsCard}>
        {(Object.entries(digest.counts) as [string, number][]).map(([cat, n]) => (
          <View key={cat} style={styles.countRow}>
            <Text style={styles.countLabel}>
              {CATEGORY_EMOJI[cat] || "●"} {cat.replace("_", " ")}
            </Text>
            <Text style={styles.countValue}>{n}</Text>
          </View>
        ))}
      </View>

      {digest.needsYou.length > 0 && (
        <Text style={styles.sectionTitle}>Needs Your Attention</Text>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={digest.needsYou}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => (
          <EmailCard
            email={item}
            onPress={() => navigation.navigate("EmailDetail", { id: item.id })}
          />
        )}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          digest.total === 0 ? (
            <Text style={styles.emptyText}>No emails today yet.</Text>
          ) : (
            <Text style={styles.emptyText}>Nothing needs your attention right now. 🎉</Text>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.bg },
  list: { paddingBottom: 100 },

  summarySection: { padding: spacing.md },
  dateText: { color: colors.text, fontSize: fontSize.lg, fontWeight: "700", marginBottom: spacing.md },

  statsRow: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md },
  statBox: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: spacing.md,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  statNum: { color: colors.text, fontSize: fontSize.xxl, fontWeight: "800" },
  statLabel: { color: colors.textMuted, fontSize: fontSize.sm, marginTop: spacing.xs },

  countsCard: {
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: spacing.md,
  },
  countRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: spacing.xs + 2,
  },
  countLabel: { color: colors.text, fontSize: fontSize.md },
  countValue: { color: colors.text, fontSize: fontSize.md, fontWeight: "600" },

  sectionTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "700",
    marginBottom: spacing.sm,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
  },
});

