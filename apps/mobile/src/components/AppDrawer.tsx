import React, { useEffect, useRef } from "react";
import {
  Animated,
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import type {
  Category,
  DrawerRoute,
  EmailAccount,
  EmailsSummaryResponse,
  MailboxFilter,
} from "../lib/types";
import { colors, fontSize, spacing } from "../lib/theme";

const DRAWER_WIDTH = Math.min(Dimensions.get("window").width * 0.82, 320);

interface Props {
  visible: boolean;
  onClose: () => void;
  activeRoute: DrawerRoute;
  filter: MailboxFilter;
  accounts: EmailAccount[];
  summary: EmailsSummaryResponse | null;
  onSelectMailbox: (filter: MailboxFilter) => void;
  onNavigateRoute: (route: DrawerRoute) => void;
}

const CATEGORY_ITEMS: {
  category: Category;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { category: "IMPORTANT", label: "Important", icon: "alert-circle-outline" },
  { category: "NORMAL", label: "Normal", icon: "mail-open-outline" },
  { category: "PROMOTION", label: "Promotions", icon: "pricetag-outline" },
  { category: "LOW_PRIORITY", label: "Low Priority", icon: "archive-outline" },
];

function formatCount(count: number | undefined): string | null {
  if (!count || count <= 0) return null;
  return count > 999 ? "999+" : String(count);
}

/** Slide-out navigation drawer modeled after minimalist dark mail clients. */
export function AppDrawer({
  visible,
  onClose,
  activeRoute,
  filter,
  accounts,
  summary,
  onSelectMailbox,
  onNavigateRoute,
}: Props) {
  const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 210,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 210,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      slideAnim.setValue(-DRAWER_WIDTH);
      fadeAnim.setValue(0);
    }
  }, [visible, slideAnim, fadeAnim]);

  const isInboxAll =
    activeRoute === "Inbox" && !filter.category && !filter.accountId;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        <Animated.View
          style={[
            styles.drawer,
            { width: DRAWER_WIDTH, transform: [{ translateX: slideAnim }] },
          ]}
        >
          <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Primary Mail section */}
              <Text style={styles.sectionHeader}>Mail</Text>

              <DrawerItem
                icon="mail-outline"
                label="Inbox"
                count={formatCount(summary?.unreadTotal)}
                active={isInboxAll}
                onPress={() =>
                  onSelectMailbox({
                    category: null,
                    accountId: null,
                    label: "Inbox",
                  })
                }
              />

              <DrawerItem
                icon="calendar-outline"
                label="Daily Digest"
                active={activeRoute === "Digest"}
                onPress={() => onNavigateRoute("Digest")}
              />

              {/* Categories section */}
              <Text style={[styles.sectionHeader, styles.sectionSpaced]}>
                Categories
              </Text>

              {CATEGORY_ITEMS.map((item) => {
                const active =
                  activeRoute === "Inbox" &&
                  filter.category === item.category &&
                  !filter.accountId;
                return (
                  <DrawerItem
                    key={item.category}
                    icon={item.icon}
                    label={item.label}
                    count={formatCount(summary?.byCategory[item.category])}
                    active={active}
                    onPress={() =>
                      onSelectMailbox({
                        category: item.category,
                        accountId: null,
                        label: item.label,
                      })
                    }
                  />
                );
              })}

              {/* Connected Accounts filter section */}
              {accounts.length > 0 && (
                <>
                  <View style={styles.divider} />
                  <Text style={styles.sectionHeader}>Accounts</Text>

                  {accounts.map((acc) => {
                    const active =
                      activeRoute === "Inbox" && filter.accountId === acc.id;
                    return (
                      <DrawerItem
                        key={acc.id}
                        icon="mail-unread-outline"
                        label={acc.emailAddress}
                        count={formatCount(summary?.byAccount[acc.id])}
                        active={active}
                        onPress={() =>
                          onSelectMailbox({
                            category: null,
                            accountId: acc.id,
                            label: acc.emailAddress,
                          })
                        }
                      />
                    );
                  })}
                </>
              )}
            </ScrollView>

            {/* Footer pinned Settings */}
            <View style={styles.footer}>
              <DrawerItem
                icon="settings-outline"
                label="Settings"
                active={activeRoute === "Settings"}
                onPress={() => onNavigateRoute("Settings")}
                hideChevron
              />
            </View>
          </SafeAreaView>
        </Animated.View>
      </View>
    </Modal>
  );
}

interface DrawerItemProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  count?: string | null;
  active: boolean;
  hideChevron?: boolean;
  onPress: () => void;
}

function DrawerItem({
  icon,
  label,
  count,
  active,
  hideChevron,
  onPress,
}: DrawerItemProps) {
  return (
    <TouchableOpacity
      style={[styles.item, active && styles.itemActive]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Ionicons
        name={icon}
        size={20}
        color={active ? "#ffffff" : colors.accentText}
        style={styles.itemIcon}
      />
      <Text
        style={[styles.itemLabel, active && styles.itemLabelActive]}
        numberOfLines={1}
      >
        {label}
      </Text>
      {count ? (
        <View style={[styles.countPill, active && styles.countPillActive]}>
          <Text style={[styles.countText, active && styles.countTextActive]}>
            {count}
          </Text>
        </View>
      ) : null}
      {!hideChevron && (
        <Ionicons
          name="caret-back"
          size={11}
          color={active ? "#ffffff" : colors.textMuted}
          style={styles.chevron}
        />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: "row",
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
  },
  drawer: {
    backgroundColor: colors.drawerBg,
    height: "100%",
    borderRightWidth: 1,
    borderRightColor: colors.divider,
  },
  safeArea: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  sectionHeader: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontWeight: "600",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  sectionSpaced: {
    marginTop: spacing.md,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
    marginVertical: spacing.md,
    marginHorizontal: spacing.sm,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderRadius: 28,
    marginVertical: 2,
  },
  itemActive: {
    backgroundColor: colors.accent,
  },
  itemIcon: {
    marginRight: spacing.md,
  },
  itemLabel: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "500",
  },
  itemLabelActive: {
    color: "#ffffff",
    fontWeight: "600",
  },
  countPill: {
    backgroundColor: "rgba(134, 180, 249, 0.14)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    marginRight: spacing.sm,
  },
  countPillActive: {
    backgroundColor: "#d9e4f5",
  },
  countText: {
    color: colors.textSecondary,
    fontSize: fontSize.xs,
    fontWeight: "700",
  },
  countTextActive: {
    color: "#113366",
  },
  chevron: {
    opacity: 0.7,
  },
});
