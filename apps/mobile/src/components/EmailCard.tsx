import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import type { Category, EmailSummary } from "../lib/types";
import { colors, fontSize, spacing } from "../lib/theme";

const BADGE_COLORS: Record<Category, string> = {
  IMPORTANT: colors.important,
  NORMAL: colors.normal,
  PROMOTION: colors.promotion,
  LOW_PRIORITY: colors.lowPriority,
};

const BADGE_LABELS: Record<Category, string> = {
  IMPORTANT: "Important",
  NORMAL: "Normal",
  PROMOTION: "Promo",
  LOW_PRIORITY: "Low",
};

interface Props {
  email: EmailSummary;
  accountEmail?: string;
  onPress: () => void;
}

export function EmailCard({ email, accountEmail, onPress }: Props) {
  const badge = email.displayCategory;

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.topRow}>
        <Text style={[styles.sender, !email.isRead && styles.unread]} numberOfLines={1}>
          {email.senderName || email.senderAddress}
        </Text>
        <View style={[styles.badge, { backgroundColor: BADGE_COLORS[badge] }]}>
          <Text style={styles.badgeText}>{BADGE_LABELS[badge]}</Text>
        </View>
      </View>

      <Text style={[styles.subject, !email.isRead && styles.unread]} numberOfLines={1}>
        {email.subject || "(no subject)"}
      </Text>

      <Text style={styles.snippet} numberOfLines={2}>
        {email.snippet}
      </Text>

      <View style={styles.bottomRow}>
        <Text style={styles.meta}>
          {new Date(email.receivedAt).toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </Text>
        {accountEmail && (
          <Text style={styles.meta} numberOfLines={1}>
            {accountEmail}
          </Text>
        )}
        <Text style={styles.score}>Score {email.priorityScore}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: spacing.md,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.xs,
  },
  sender: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    flex: 1,
    marginRight: spacing.sm,
  },
  unread: {
    color: colors.text,
    fontWeight: "700",
  },
  badge: {
    borderRadius: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  badgeText: {
    color: "#fff",
    fontSize: fontSize.xs,
    fontWeight: "600",
  },
  subject: {
    color: colors.text,
    fontSize: fontSize.md,
    marginBottom: spacing.xs,
  },
  snippet: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    lineHeight: 18,
    marginBottom: spacing.sm,
  },
  bottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  meta: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
  },
  score: {
    color: colors.primary,
    fontSize: fontSize.xs,
    fontWeight: "600",
  },
});

