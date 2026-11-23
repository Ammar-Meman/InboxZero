import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import type { EmailSummary } from "../lib/types";
import { AVATAR_PALETTE, colors, fontSize, spacing } from "../lib/theme";

interface Props {
  email: EmailSummary;
  onPress: () => void;
}

function getInitials(name: string | null, address: string): string {
  const source = (name || address).trim();
  const words = source.split(/[\s.@_-]+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase() || "?";
}

function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday.getTime() - 86_400_000);

  if (date >= startOfToday) {
    return date.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  if (date >= startOfYesterday) {
    return "Yesterday";
  }
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

/** Flat, distraction-free mail row matching clean dark inbox layouts. */
export function EmailCard({ email, onPress }: Props) {
  const displaySender = email.senderName || email.senderAddress;
  const initials = getInitials(email.senderName, email.senderAddress);
  const avatarBg = getAvatarColor(email.senderAddress);
  const unread = !email.isRead;
  const isImportant = email.displayCategory === "IMPORTANT";

  return (
    <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.dotColumn}>
        {unread && <View style={styles.unreadDot} />}
      </View>

      <View style={[styles.avatar, { backgroundColor: avatarBg }]}>
        <Text style={styles.avatarText}>{initials}</Text>
      </View>

      <View style={styles.content}>
        <View style={styles.topLine}>
          <Text
            style={[styles.sender, unread && styles.senderUnread]}
            numberOfLines={1}
          >
            {displaySender}
          </Text>
          {isImportant && <View style={styles.importantDot} />}
          <Text style={styles.dateText}>{formatShortDate(email.receivedAt)}</Text>
        </View>

        <Text
          style={[styles.subject, unread && styles.subjectUnread]}
          numberOfLines={1}
        >
          {email.subject || "(no subject)"}
        </Text>

        <Text style={styles.snippet} numberOfLines={1}>
          {email.snippet}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 11,
    paddingRight: spacing.md,
    paddingLeft: spacing.xs + 2,
    backgroundColor: colors.bg,
  },
  dotColumn: {
    width: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.unreadDot,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.md - 2,
  },
  avatarText: {
    color: "#ffffff",
    fontSize: fontSize.sm,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  content: {
    flex: 1,
  },
  topLine: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 2,
  },
  sender: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: fontSize.md + 0.5,
    fontWeight: "500",
    marginRight: spacing.sm,
  },
  senderUnread: {
    color: colors.text,
    fontWeight: "700",
  },
  importantDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.important,
    marginRight: 6,
  },
  dateText: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
  },
  subject: {
    color: colors.textSecondary,
    fontSize: fontSize.sm + 1,
    fontWeight: "400",
    marginBottom: 2,
  },
  subjectUnread: {
    color: colors.text,
    fontWeight: "600",
  },
  snippet: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
});
