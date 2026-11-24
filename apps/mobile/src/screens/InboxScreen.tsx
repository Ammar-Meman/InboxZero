import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../lib/api";
import type {
  EmailAccount,
  EmailSummary,
  MailboxFilter,
  PageInfo,
} from "../lib/types";
import { EmailCard } from "../components/EmailCard";
import { TopBar } from "../components/TopBar";
import { colors, fontSize, spacing } from "../lib/theme";

type Nav = NativeStackNavigationProp<{ EmailDetail: { id: string } }>;

interface Props {
  filter: MailboxFilter;
  accounts: EmailAccount[];
  onOpenDrawer: () => void;
  onOpenDigest: () => void;
  onDataUpdated: () => void;
}

interface EmailSection {
  title: string;
  data: EmailSummary[];
}

function groupByDateBucket(emails: EmailSummary[]): EmailSection[] {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfThisWeek = startOfToday - 6 * 86_400_000;
  const startOfLastWeek = startOfToday - 13 * 86_400_000;

  const buckets = new Map<string, EmailSummary[]>();
  const add = (label: string, item: EmailSummary) => {
    const list = buckets.get(label);
    if (list) list.push(item);
    else buckets.set(label, [item]);
  };

  for (const email of emails) {
    const t = new Date(email.receivedAt).getTime();
    if (t >= startOfToday) add("Today", email);
    else if (t >= startOfYesterday) add("Yesterday", email);
    else if (t >= startOfThisWeek) add("This week", email);
    else if (t >= startOfLastWeek) add("Last week", email);
    else add("Earlier", email);
  }

  return Array.from(buckets.entries()).map(([title, data]) => ({ title, data }));
}

export function InboxScreen({
  filter,
  onOpenDrawer,
  onOpenDigest,
  onDataUpdated,
}: Props) {
  const navigation = useNavigation<Nav>();
  const [emails, setEmails] = useState<EmailSummary[]>([]);
  const [pageInfo, setPageInfo] = useState<PageInfo>({
    hasMore: false,
    nextCursor: null,
  });
  const [focusedOnly, setFocusedOnly] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const fetchEmails = useCallback(
    async (cursor?: string) => {
      const params = new URLSearchParams();
      params.set("limit", "30");
      if (filter.category) params.set("category", filter.category);
      if (filter.accountId) params.set("accountId", filter.accountId);
      if (focusedOnly && !filter.category) params.set("category", "IMPORTANT");
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (cursor) params.set("cursor", cursor);

      return api<{ emails: EmailSummary[]; pageInfo: PageInfo }>(
        `/emails?${params}`,
      );
    },
    [filter.category, filter.accountId, focusedOnly, searchQuery],
  );

  const loadFirst = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchEmails();
      setEmails(res.emails);
      setPageInfo(res.pageInfo);
      onDataUpdated();
    } catch (err) {
      console.warn("Failed to fetch emails:", err);
    }
    setLoading(false);
    setRefreshing(false);
  }, [fetchEmails, onDataUpdated]);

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

  const sections = useMemo(() => groupByDateBucket(emails), [emails]);

  const subtitle = useMemo(() => {
    if (filter.accountId) return filter.label;
    if (filter.category) return "Category View";
    return focusedOnly ? "Focused List" : "All Mail";
  }, [filter, focusedOnly]);

  const headerTitle = filter.accountId ? "Inbox" : filter.label;

  return (
    <View style={styles.container}>
      <TopBar
        title={headerTitle}
        subtitle={subtitle}
        onOpenDrawer={onOpenDrawer}
        rightContent={
          <>
            {!filter.category && (
              <TouchableOpacity
                style={[styles.focusToggle, focusedOnly && styles.focusToggleOn]}
                onPress={() => setFocusedOnly((prev) => !prev)}
                activeOpacity={0.75}
              >
                <View
                  style={[styles.focusKnob, focusedOnly && styles.focusKnobOn]}
                >
                  <Ionicons
                    name="checkmark"
                    size={12}
                    color={focusedOnly ? colors.bg : colors.textSecondary}
                  />
                </View>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => {
                if (searchOpen && searchQuery) setSearchQuery("");
                setSearchOpen((prev) => !prev);
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons
                name={searchOpen ? "close-outline" : "search-outline"}
                size={22}
                color={colors.text}
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onOpenDigest}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="calendar-outline" size={22} color={colors.text} />
            </TouchableOpacity>
          </>
        }
      />

      {searchOpen && (
        <View style={styles.searchBar}>
          <Ionicons
            name="search-outline"
            size={18}
            color={colors.textMuted}
            style={styles.searchIcon}
          />
          <TextInput
            style={styles.searchInput}
            placeholder="Search sender, subject, or content"
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accentText} size="large" />
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => (
            <Text style={styles.sectionHeader}>{section.title}</Text>
          )}
          renderItem={({ item }) => (
            <EmailCard
              email={item}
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
              tintColor={colors.accentText}
            />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                color={colors.accentText}
                style={{ marginVertical: spacing.md }}
              />
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Ionicons
                name="mail-open-outline"
                size={36}
                color={colors.textMuted}
              />
              <Text style={styles.emptyText}>
                {searchQuery.trim()
                  ? "No matching emails found."
                  : focusedOnly
                    ? "No important emails right now."
                    : "No emails yet. Pull down to refresh."}
              </Text>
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
  list: { paddingBottom: 48 },
  sectionHeader: {
    color: colors.textSecondary,
    fontSize: fontSize.md,
    fontWeight: "600",
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs + 2,
    backgroundColor: colors.bg,
  },
  focusToggle: {
    width: 44,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 3,
    justifyContent: "center",
    alignItems: "flex-start",
  },
  focusToggleOn: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accentText,
    alignItems: "flex-end",
  },
  focusKnob: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  focusKnobOn: {
    backgroundColor: colors.accentText,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  searchIcon: {
    marginRight: spacing.sm,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    paddingVertical: 4,
  },
  emptyWrap: {
    alignItems: "center",
    marginTop: spacing.xl * 2,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
