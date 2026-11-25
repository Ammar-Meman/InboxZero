import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../lib/api";
import type { EmailDetail, Feedback } from "../lib/types";
import { colors, fontSize, spacing } from "../lib/theme";

type Props = NativeStackScreenProps<{ EmailDetail: { id: string } }, "EmailDetail">;

const BADGE_COLORS: Record<string, string> = {
  IMPORTANT: colors.important,
  NORMAL: colors.normal,
  PROMOTION: colors.promotion,
  LOW_PRIORITY: colors.lowPriority,
};

const SIGNAL_LABELS: Record<string, string> = {
  direct_recipient: "Direct recipient (To: you)",
  not_bulk: "Not bulk / personal email",
  action_keyword: "Action keyword detected",
  transactional_keyword: "Transactional keyword",
  gmail_important: "Gmail marked as Important",
  no_reply_sender: "No-reply sender address",
  has_list_headers: "Mailing list headers",
  gmail_promotions: "Gmail Promotions category",
  opportunity_keyword: "Opportunity keyword",
};

function formatSignal(signal: string): string {
  return SIGNAL_LABELS[signal] || signal.replace(/_/g, " ");
}

export function EmailDetailScreen({ route }: Props) {
  const { id } = route.params;
  const [email, setEmail] = useState<EmailDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedbackLoading, setFeedbackLoading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const data = await api<EmailDetail>(`/emails/${id}`);
        setEmail(data);
      } catch (err: any) {
        Alert.alert("Error", err.message);
      }
      setLoading(false);
    })();
  }, [id]);

  const sendFeedback = async (feedback: Feedback) => {
    if (!email) return;
    setFeedbackLoading(true);
    try {
      const res = await api<{ displayCategory: string; feedback: Feedback }>(
        `/emails/${id}/feedback`,
        { method: "PATCH", body: { feedback } },
      );
      setEmail((prev) =>
        prev
          ? {
              ...prev,
              feedback: res.feedback,
              displayCategory: res.displayCategory as any,
            }
          : prev,
      );
    } catch (err: any) {
      Alert.alert("Error", err.message);
    }
    setFeedbackLoading(false);
  };

  if (loading || !email) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accentText} size="large" />
      </View>
    );
  }

  const matched = email.reason?.matched ?? [];
  const override = email.reason?.override;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <View
          style={[
            styles.badge,
            { backgroundColor: BADGE_COLORS[email.displayCategory] ?? colors.lowPriority },
          ]}
        >
          <Text style={styles.badgeText}>{email.displayCategory}</Text>
        </View>
        <Text style={styles.score}>Score: {email.priorityScore}</Text>
      </View>

      <Text style={styles.subject}>{email.subject || "(no subject)"}</Text>

      <Text style={styles.senderLine}>
        From:{" "}
        {email.senderName
          ? `${email.senderName} <${email.senderAddress}>`
          : email.senderAddress}
      </Text>
      <Text style={styles.meta}>To: {email.account.emailAddress}</Text>
      <Text style={styles.meta}>
        {new Date(email.receivedAt).toLocaleString()}
      </Text>

      <View style={styles.snippetBox}>
        <Text style={styles.snippetText}>{email.snippet}</Text>
      </View>

      <Text style={styles.sectionTitle}>Score Breakdown</Text>
      <View style={styles.breakdownCard}>
        {matched.length === 0 && !override ? (
          <Text style={styles.meta}>No breakdown available.</Text>
        ) : (
          matched.map((r, i) => (
            <View key={i} style={styles.reasonRow}>
              <Text style={styles.reasonLabel}>{formatSignal(r.signal)}</Text>
              <Text
                style={[
                  styles.reasonPoints,
                  { color: r.points >= 0 ? colors.primary : colors.danger },
                ]}
              >
                {r.points >= 0 ? "+" : ""}
                {r.points}
              </Text>
            </View>
          ))
        )}
        {override && (
          <View style={styles.reasonRow}>
            <View style={styles.overrideLeft}>
              <Ionicons
                name="flash-outline"
                size={14}
                color={colors.warning}
                style={{ marginRight: 6 }}
              />
              <Text style={[styles.reasonLabel, { color: colors.warning }]}>
                {override.replace(/_/g, " ")}
              </Text>
            </View>
            <Text style={[styles.reasonPoints, { color: colors.warning }]}>
              min 70
            </Text>
          </View>
        )}
        <View style={[styles.reasonRow, styles.totalRow]}>
          <Text style={[styles.reasonLabel, { fontWeight: "700" }]}>
            Total Score
          </Text>
          <Text
            style={[
              styles.reasonPoints,
              { color: colors.accentText, fontWeight: "700" },
            ]}
          >
            {email.priorityScore}
          </Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Your Feedback</Text>
      <View style={styles.feedbackRow}>
        <TouchableOpacity
          style={[
            styles.feedbackButton,
            email.feedback === "MATTERS" && styles.feedbackActive,
          ]}
          onPress={() =>
            sendFeedback(email.feedback === "MATTERS" ? null : "MATTERS")
          }
          disabled={feedbackLoading}
        >
          <Ionicons
            name="thumbs-up-outline"
            size={16}
            color={email.feedback === "MATTERS" ? colors.text : colors.textMuted}
          />
          <Text
            style={[
              styles.feedbackText,
              email.feedback === "MATTERS" && styles.feedbackTextActive,
            ]}
          >
            This Matters
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.feedbackButton,
            email.feedback === "NOT_MATTERS" && styles.feedbackActiveBad,
          ]}
          onPress={() =>
            sendFeedback(email.feedback === "NOT_MATTERS" ? null : "NOT_MATTERS")
          }
          disabled={feedbackLoading}
        >
          <Ionicons
            name="thumbs-down-outline"
            size={16}
            color={email.feedback === "NOT_MATTERS" ? colors.text : colors.textMuted}
          />
          <Text
            style={[
              styles.feedbackText,
              email.feedback === "NOT_MATTERS" && styles.feedbackTextActive,
            ]}
          >
            Doesn't Matter
          </Text>
        </TouchableOpacity>
      </View>

      {email.labelIds.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Gmail Labels</Text>
          <View style={styles.labelsRow}>
            {email.labelIds.map((l) => (
              <View key={l} style={styles.labelChip}>
                <Text style={styles.labelText}>{l}</Text>
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, paddingBottom: 60 },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.bg,
  },

  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.sm,
  },
  badge: {
    borderRadius: 6,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
  },
  badgeText: { color: "#fff", fontSize: fontSize.xs, fontWeight: "600" },
  score: { color: colors.accentText, fontSize: fontSize.md, fontWeight: "700" },

  subject: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "700",
    marginBottom: spacing.sm,
  },
  senderLine: { color: colors.text, fontSize: fontSize.sm, marginBottom: spacing.xs },
  meta: { color: colors.textMuted, fontSize: fontSize.sm, marginBottom: spacing.xs },

  snippetBox: {
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: spacing.md,
    marginTop: spacing.md,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  snippetText: { color: colors.text, fontSize: fontSize.md, lineHeight: 22 },

  sectionTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "700",
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  breakdownCard: {
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  reasonRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing.xs + 2,
  },
  overrideLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
  },
  reasonLabel: { color: colors.text, fontSize: fontSize.sm, flex: 1 },
  reasonPoints: { fontSize: fontSize.sm, fontWeight: "600" },

  feedbackRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  feedbackButton: {
    flex: 1,
    flexDirection: "row",
    gap: spacing.xs + 2,
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: spacing.md,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  feedbackActive: {
    borderColor: colors.primary,
    backgroundColor: "rgba(74,222,128,0.1)",
  },
  feedbackActiveBad: {
    borderColor: colors.danger,
    backgroundColor: "rgba(248,113,113,0.1)",
  },
  feedbackText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "600",
  },
  feedbackTextActive: { color: colors.text },

  labelsRow: { flexWrap: "wrap", flexDirection: "row", gap: spacing.sm },
  labelChip: {
    backgroundColor: colors.cardBorder,
    borderRadius: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  labelText: { color: colors.textMuted, fontSize: fontSize.xs },
});
