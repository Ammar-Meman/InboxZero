import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import type { Category } from "../lib/types";
import { colors, fontSize, spacing } from "../lib/theme";

const FILTERS: { label: string; value: Category | null }[] = [
  { label: "All", value: null },
  { label: "Important", value: "IMPORTANT" },
  { label: "Normal", value: "NORMAL" },
  { label: "Promo", value: "PROMOTION" },
  { label: "Low", value: "LOW_PRIORITY" },
];

interface Props {
  selected: Category | null;
  onChange: (value: Category | null) => void;
}

export function CategoryFilter({ selected, onChange }: Props) {
  return (
    <View style={styles.row}>
      {FILTERS.map((f) => {
        const active = f.value === selected;
        return (
          <TouchableOpacity
            key={f.label}
            style={[styles.chip, active && styles.chipActive]}
            onPress={() => onChange(f.value)}
          >
            <Text style={[styles.chipText, active && styles.chipTextActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "500",
  },
  chipTextActive: {
    color: colors.bg,
    fontWeight: "700",
  },
});

