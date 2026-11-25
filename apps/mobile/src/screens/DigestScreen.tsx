import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../lib/api";
import type { DigestResponse } from "../lib/types";
import { EmailCard } from "../components/EmailCard";
import { TopBar } from "../components/TopBar";
import { colors, fontSize, spacing } from "../lib/theme";

type Nav = NativeStackNavigationProp<{ EmailDetail: { id: string } }>;

interface Props {
  onOpenDrawer: () => void;
}

const CATEGORY_META: Record<string, { label: string; dotColor: string }> = {
  IMPORTANT: { label: "Important", dotColor: colors.important },
  NORMAL: { label: "Normal", dotColor: colors.normal },
  PROMOTION: { label: "Promotions", dotColor: colors.promotion },
  LOW_PRIORITY: { label: "Low Priority", dotColor: colors.lowPriority },
};

export function DigestScreen({ onOpenDrawer }: Props) {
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
      <View style={styles.container}>
        <TopBar title="Daily Digest" onOpenDrawer={onOpenDrawer} />
        <View style={styles.center}>
          <ActivityIndicator color={colors.accentText} size="large" />
        </View>
      </View>
    );
  }

  const header = (
    <View style={styles.summarySection}>
      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>{digest.total}</Text>
          <Text style={styles.statLabel}>Received Today</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: colors.accentText }]}>
            {digest.unread}
          </Text>
          <Text style={styles.statLabel}>Unread</Text>
        </View>
      </View>

      <View style={styles.countsCard}>
        {(Object.entries(digest.counts) as [string, number][]).map(([cat, n]) => {
          const meta = CATEGORY_META[cat] ?? {
            label: cat,
            dotColor: colors.textMuted,
          };
          return (
            <View key={cat} style={styles.countRow}>
              <View style={styles.countLeft}>
                <View style={[styles.dot, { backgroundColor: meta.dotColor }]} />
                <Text style={styles.countLabel}>{meta.label}</Text>
              </View>
              <Text style={styles.countValue}>{n}</Text>
            </View>
          );
        })}
      </View>

      {digest.needsYou.length > 0 && (
        <Text style={styles.sectionTitle}>Needs Your Attention</Text>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <TopBar
        title="Daily Digest"
        subtitle={digest.date}
        onOpenDrawer={onOpenDrawer}
      />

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
            tintColor={colors.accentText}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Ionicons
              name="checkmark-circle-outline"
              size={34}
              color={colors.textMuted}
            />
            <Text style={styles.emptyText}>
              {digest.total === 0
                ? "No emails today yet."
                : "Nothing urgent needs your attention right now."}
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  list: { paddingBottom: 48 },

  summarySection: { padding: spacing.md },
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
  statNum: { color: colors.text, fontSize: fontSize.xxl, fontWeight: "700" },
  statLabel: { color: colors.textMuted, fontSize: fontSize.xs, marginTop: spacing.xs },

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
    alignItems: "center",
    paddingVertical: spacing.xs + 3,
  },
  countLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  countLabel: { color: colors.text, fontSize: fontSize.md },
  countValue: { color: colors.text, fontSize: fontSize.md, fontWeight: "600" },

  sectionTitle: {
    color: colors.textSecondary,
    fontSize: fontSize.md,
    fontWeight: "600",
    marginTop: spacing.xs,
  },
  emptyWrap: {
    alignItems: "center",
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
