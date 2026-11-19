import React, { useCallback, useEffect, useState } from "react";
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
import type { Category, EmailAccount, EmailSummary, PageInfo } from "../lib/types";
import { EmailCard } from "../components/EmailCard";
import { CategoryFilter } from "../components/CategoryFilter";
import { colors, fontSize, spacing } from "../lib/theme";

type Nav = NativeStackNavigationProp<{ EmailDetail: { id: string } }>;

export function InboxScreen() {
  const navigation = useNavigation<Nav>();
  const [emails, setEmails] = useState<EmailSummary[]>([]);
  const [pageInfo, setPageInfo] = useState<PageInfo>({ hasMore: false, nextCursor: null });
  const [accounts, setAccounts] = useState<Record<string, string>>({});
  const [category, setCategory] = useState<Category | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Build an accountId → emailAddress lookup.
  useEffect(() => {
    api<{ accounts: EmailAccount[] }>("/accounts").then((res) => {
      const map: Record<string, string> = {};
      for (const a of res.accounts) map[a.id] = a.emailAddress;
      setAccounts(map);
    });
  }, []);

  const fetchEmails = useCallback(
    async (cursor?: string) => {
      const params = new URLSearchParams();
      params.set("limit", "25");
      if (category) params.set("category", category);
      if (cursor) params.set("cursor", cursor);

      const res = await api<{ emails: EmailSummary[]; pageInfo: PageInfo }>(
        `/emails?${params}`,
      );
      return res;
    },
    [category],
  );

  const loadFirst = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchEmails();
      setEmails(res.emails);
      setPageInfo(res.pageInfo);
    } catch (err) {
      console.warn("Failed to fetch emails:", err);
    }
    setLoading(false);
    setRefreshing(false);
  }, [fetchEmails]);

  // Reload when the tab is focused or the category filter changes.
  useFocusEffect(
    useCallback(() => {
      loadFirst();
    }, [loadFirst]),
  );

  const loadMore = async () => {
    if (!pageInfo.hasMore || loadingMore || !pageInfo.nextCursor) return;
    setLoadingMore(true);
    try {
      const res = await fetchEmails(pageInfo.nextCursor);
      setEmails((prev) => [...prev, ...res.emails]);
      setPageInfo(res.pageInfo);
    } catch (err) {
      console.warn("Failed to load more emails:", err);
    }
    setLoadingMore(false);
  };

  return (
    <View style={styles.container}>
      <CategoryFilter selected={category} onChange={setCategory} />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : (
        <FlatList
          data={emails}
          keyExtractor={(e) => e.id}
          renderItem={({ item }) => (
            <EmailCard
              email={item}
              accountEmail={accounts[item.accountId]}
              onPress={() => navigation.navigate("EmailDetail", { id: item.id })}
            />
          )}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadFirst();
              }}
              tintColor={colors.primary}
            />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                color={colors.primary}
                style={{ marginVertical: spacing.md }}
              />
            ) : undefined
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {category ? `No ${category.toLowerCase()} emails.` : "No emails yet. Sync an account first."}
            </Text>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  list: { paddingTop: spacing.sm, paddingBottom: 100 },
  emptyText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
    marginTop: spacing.xl,
  },
});

